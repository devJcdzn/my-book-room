import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

// Execute the actual Swift state engine. Only the App Group directory is replaced
// with an isolated folder; transitions, locking, serialization and recovery are unchanged.
test('native session transitions persist, reject stale actions and never resurrect cleared timers', { skip: process.platform !== 'darwin' }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'nookly-session-state-'));
  try {
    const storage = join(directory, 'storage');
    await mkdir(storage);
    const source = await readFile(resolve('modules/reading-session/ios/ReadingSessionState.swift'), 'utf8');
    const original = 'FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)';
    assert.ok(source.includes(original));
    await writeFile(join(directory, 'State.swift'), source.replace(original, `URL(string: ${JSON.stringify('file://' + storage)})`));
    await writeFile(join(directory, 'main.swift'), `
import Foundation
func require(_ condition: @autoclosure () -> Bool, _ message: String) { if !condition() { fatalError(message) } }
func revision(_ state: [String: Any]) -> Int { state["revision"] as! Int }
func timer(_ state: [String: Any]) -> [String: Any] { state["timer"] as! [String: Any] }
let payload: [String: Any] = ["id": "session-a", "bookId": "book-a", "bookTitle": "Livro", "phase": "running", "elapsedMs": 0.0,
  "startedAt": "2026-11-20T12:00:00.000Z", "segmentStartedAt": "2026-11-20T12:00:00.000Z"]
let start = ReadingSessionState.milliseconds(payload["startedAt"] as! String)
let empty = try ReadingSessionState.read("guest")
let active = try ReadingSessionState.isActive("guest")
let file = try ReadingSessionState.directory().appendingPathComponent("reading-session.json")
require(!active && revision(empty) == 0, "read must not activate a session")
require(!FileManager.default.fileExists(atPath: file.path), "read must not create a ledger")
var state = try ReadingSessionState.activate("guest", legacy: payload)
require(revision(state) == 1, "legacy timer must migrate once")
state = try ReadingSessionState.command("guest", revision: 1, id: "session-a", action: "pause", external: true, now: start + 10000)
require(timer(state)["elapsedMs"] as! Double == 10000, "pause must capture elapsed segment")
let duplicate = try ReadingSessionState.command("guest", revision: 1, id: "session-a", action: "pause", external: true, now: start + 14000)
require(revision(duplicate) == revision(state), "old revision must not change state")
state = try ReadingSessionState.command("guest", revision: revision(state), id: "session-a", action: "resume", external: true, now: start + 20000)
state = try ReadingSessionState.command("guest", revision: revision(state), id: "session-a", action: "review", external: true, now: start + 25000)
require(timer(state)["elapsedMs"] as! Double == 15000, "paused time must be excluded")
require(timer(state)["phase"] as! String == "review", "finish must stop at review")
require(state["pendingReview"] as! Bool, "external finish must request review handoff")
require(timer(state)["endingPage"] == nil, "external finish must not invent pages")
let resumed = try ReadingSessionState.command("guest", revision: revision(state), id: "session-a", action: "resume", external: true, now: start + 30000)
require(revision(resumed) == revision(state), "notification cannot resume review")
try ReadingSessionState.acknowledge("guest", id: "session-a")
state = try ReadingSessionState.read("guest")
require(state["pendingReview"] as! Bool == false, "review route must acknowledge handoff")
state = try ReadingSessionState.command("guest", revision: revision(state), id: "session-a", action: "return", now: start + 30000)
require(timer(state)["phase"] as! String == "paused", "app can return from review to paused")
require(timer(state)["endedAt"] == nil, "return must clear end date")
state = try ReadingSessionState.command("guest", revision: revision(state), id: "session-a", action: "clear")
require(state["timer"] is NSNull, "clear must persist a tombstone")
state = try ReadingSessionState.activate("guest", legacy: payload)
require(state["timer"] is NSNull, "old JS snapshot cannot resurrect cleared timer")
state = try ReadingSessionState.command("guest", revision: revision(state), id: "session-a", action: "start", payload: payload)
let runningRevision = revision(state)
_ = try ReadingSessionState.activate("user:b", legacy: nil)
let previous = try ReadingSessionState.read("guest")
require(timer(previous)["phase"] as! String == "paused", "switching account must pause old session")
let foreign = try ReadingSessionState.command("guest", revision: revision(previous), id: "session-a", action: "resume", external: true)
require(timer(foreign)["phase"] as! String == "paused", "old account action must be rejected")
require(revision(foreign) > runningRevision, "account boundary must invalidate old revisions")
let restored = try ReadingSessionState.activate("guest", legacy: nil)
require(timer(restored)["id"] as! String == "session-a", "native state must survive a fresh read")
let wrong = try ReadingSessionState.command("guest", revision: revision(restored), id: "another-session", action: "clear")
require(wrong["timer"] is [String: Any], "another session cannot clear this one")
try Data("[]".utf8).write(to: ReadingSessionState.directory().appendingPathComponent("reading-session.json"))
do { _ = try ReadingSessionState.read("guest"); fatalError("invalid storage must not reset silently") } catch {}
print("native session state passed")
`);
    execFileSync('xcrun', ['swiftc', join(directory, 'State.swift'), join(directory, 'main.swift'), '-o', join(directory, 'state-tests')], { stdio: 'pipe' });
    assert.match(execFileSync(join(directory, 'state-tests'), { encoding: 'utf8' }), /native session state passed/);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
