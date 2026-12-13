import { mkdir, readdir, copyFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
const web = fileURLToPath(new URL("..", import.meta.url));
const sources = [
  ["core", "room-3d-prototype/glb", ".glb"],
  ["collections", "room-collections", ".glb"],
  ["decor", "literary-decor", ".glb"],
  ["previews", "collection-showcase", ".webp"],
];
const maps = {};
for (const [group, folder, extension] of sources) {
  const source = path.resolve(web, "../output", folder);
  const target = path.join(web, "public/models", group);
  await mkdir(target, { recursive: true });
  maps[group] = {};
  for (const name of (await readdir(source, { recursive: true }))
    .filter((n) => n.endsWith(extension))
    .sort()) {
    await copyFile(
      path.join(source, name),
      path.join(target, path.basename(name)),
    );
    maps[group][path.basename(name, extension)] =
      `/models/${group}/${path.basename(name)}`;
  }
}
await writeFile(
  path.join(web, "src/lib/room-assets.generated.json"),
  JSON.stringify(maps, null, 2) + "\n",
);
console.log(
  Object.entries(maps)
    .map(([k, v]) => `${k}: ${Object.keys(v).length}`)
    .join(", "),
);

// Compile data-only palette definitions; never import the React Native theme at runtime.
const { readFile } = await import("node:fs/promises");
const ts = (await import("typescript")).default;
const theme = await readFile(path.resolve(web, "../src/theme.ts"), "utf8");
const dark = theme.match(/export const darkTheme = (\{[\s\S]*?\n\});/);
if (!dark) throw Error("darkTheme schema changed");
const paletteSource = (
  await readFile(path.resolve(web, "../src/library-palette.ts"), "utf8")
).replace(
  /import \{ darkTheme \} from [^;]+;/,
  `const darkTheme = ${dark[1]};`,
);
const compiled = ts.transpileModule(paletteSource, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const palette = await import(
  `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`
);
const fields = [
  "LIBRARY_PALETTES",
  "SHELF_STYLES",
  "LIBRARY_WALLPAPER_EFFECTS",
  "LIBRARY_THEME_PRESETS",
  "SHELF_PROPS",
  "SHELF_PROP_DIMENSIONS",
  "MAX_SHELF_PROPS",
];
await writeFile(
  path.join(web, "src/lib/library-catalog.generated.json"),
  JSON.stringify(
    Object.fromEntries(fields.map((key) => [key, palette[key]])),
    null,
    2,
  ) + "\n",
);
await mkdir(path.join(web, "public/library-mimos"), { recursive: true });
const CHRISTMAS_MIMO_SOURCE = {
  "christmas-candy-cane": "christmas-2026/candy-cane-hanging.webp",
  "christmas-santa-hat": "christmas-2026/santa-hat-hanging.webp",
  "christmas-stocking": "christmas-2026/stocking-hanging.webp",
};
for (const { id } of palette.SHELF_PROPS) {
  const relative = CHRISTMAS_MIMO_SOURCE[id] ?? `frontal/${id}.webp`;
  await copyFile(
    path.resolve(web, `../assets/library-mimos/${relative}`),
    path.join(web, `public/library-mimos/${id}.webp`),
  );
}
console.log(`library-mimos: ${palette.SHELF_PROPS.length}`);
