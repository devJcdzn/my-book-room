const list = document.querySelector("#carousel-list");
const loadingState = document.querySelector("#loading-state");
const errorState = document.querySelector("#error-state");
const emptyState = document.querySelector("#empty-state");
const noResultsState = document.querySelector("#no-results-state");
const globalNotice = document.querySelector("#global-notice");
const refreshButton = document.querySelector("#refresh-button");
const deleteDialog = document.querySelector("#delete-dialog");
const deleteMessage = document.querySelector("#delete-message");
const confirmDeleteButton = document.querySelector("#confirm-delete-button");

let catalog = null;
let activeFilter = "all";
let query = "";
let busy = false;
let deleteTarget = null;
const openCarousels = new Set();

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(text, className, action) {
  const node = element("button", "button " + className, text);
  node.type = "button";
  node.addEventListener("click", action);
  return node;
}

function encodePath(value) {
  return value.split("/").map(encodeURIComponent).join("/");
}

function dateLabel(value) {
  if (!value) return "";
  const date = new Date(value + "T00:00:00Z");
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function showNotice(message, kind) {
  globalNotice.textContent = message;
  globalNotice.className = "notice is-" + kind;
  globalNotice.hidden = !message;
}

function hideNotice() {
  globalNotice.hidden = true;
  globalNotice.textContent = "";
}

async function request(path, method, body) {
  const response = await fetch(path, {
    method: method || "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.error || "A operação falhou.");
    error.code = data.code;
    error.status = response.status;
    throw error;
  }
  return data;
}

function setBusy(value) {
  busy = value;
  refreshButton.disabled = value;
  refreshButton.textContent = value ? "Atualizando…" : "Atualizar lista";
}

async function loadCatalog() {
  if (busy) return;
  hideNotice();
  setBusy(true);
  if (!catalog) {
    loadingState.hidden = false;
    errorState.hidden = true;
    emptyState.hidden = true;
    noResultsState.hidden = true;
    list.replaceChildren();
    list.setAttribute("aria-busy", "true");
  } else {
    list.setAttribute("aria-busy", "true");
  }

  try {
    catalog = await request("/api/carousels");
    render();
    if (!catalog.cloudAvailable) {
      showNotice(
        "O iCloud Drive não está disponível neste Mac. Os textos continuam acessíveis; o envio será liberado quando a pasta estiver montada.",
        "warning",
      );
    }
  } catch (error) {
    if (catalog) {
      showNotice("Não consegui atualizar o catálogo. A lista anterior continua disponível.", "error");
    } else {
      loadingState.hidden = true;
      emptyState.hidden = true;
      noResultsState.hidden = true;
      errorState.hidden = false;
      list.replaceChildren();
      showNotice(error.message, "error");
    }
  } finally {
    list.setAttribute("aria-busy", "false");
    setBusy(false);
  }
}

function updateOverview(items) {
  document.querySelector("#total-count").textContent = String(items.length);
  document.querySelector("#published-count").textContent = String(
    items.filter((item) => item.publicationStatus === "published").length,
  );
  document.querySelector("#exported-count").textContent = String(
    items.filter((item) => item.exported).length,
  );
  document.querySelector("#missing-count").textContent = String(
    items.filter((item) => !item.sourceAvailable).length,
  );
}

function filteredCarousels() {
  const items = catalog?.carousels || [];
  const normalizedQuery = query.trim().toLocaleLowerCase("pt-BR");

  return items.filter((item) => {
    const isPublished = item.publicationStatus === "published";
    if (activeFilter === "published" && !isPublished) return false;
    if (activeFilter === "unpublished" && isPublished) return false;
    if (activeFilter === "missing" && item.sourceAvailable) return false;
    if (!normalizedQuery) return true;
    return [item.title, item.description, item.id]
      .filter(Boolean)
      .some((value) => value.toLocaleLowerCase("pt-BR").includes(normalizedQuery));
  });
}

function makeBadge(text, variant) {
  return element("span", "badge badge-" + variant, text);
}

function makeSummary(item) {
  const summary = element("summary", "carousel-summary");
  const coverFrame = element("span", "cover-frame");
  coverFrame.setAttribute("aria-hidden", "true");

  if (item.cover && item.sourceAvailable) {
    const image = element("img");
    image.src = "/files/" + encodePath(item.cover);
    image.alt = "";
    image.loading = "lazy";
    coverFrame.append(image);
  } else {
    coverFrame.append(element("span", "cover-placeholder", "n"));
  }

  const copy = element("span", "summary-copy");
  copy.append(element("span", "carousel-title", item.title || item.id));
  const meta = element("span", "summary-meta");
  meta.append(element("span", "", dateLabel(item.createdAt) || "Data não informada"));
  meta.append(element("span", "", (item.platforms || []).join(" · ") || "Plataforma não informada"));
  meta.append(element("span", "", (item.slideCount || item.availableSlides) + " slides"));
  copy.append(meta);

  const badges = element("span", "status-stack");
  if (item.publicationStatus === "published") {
    badges.append(makeBadge("Publicado" + (item.publishedAt ? " · " + dateLabel(item.publishedAt) : ""), "published"));
  } else {
    badges.append(makeBadge("Não publicado", "pending"));
  }
  if (!item.sourceAvailable) badges.append(makeBadge("Arquivos ausentes", "missing"));
  else if (item.exported) badges.append(makeBadge("No iCloud Drive", "exported"));

  summary.append(coverFrame, copy, badges, element("span", "chevron", "⌄"));
  return summary;
}

function makeCaptionSection(item) {
  const section = element("section", "text-section");
  const heading = element("div", "section-heading");
  heading.append(element("h3", "", "Legenda"));
  const copyButton = button("Copiar legenda", "button-secondary", () => {
    copyText(item.caption || "", item.id, "Legenda copiada.");
  });
  copyButton.disabled = !item.caption;
  heading.append(copyButton);

  const caption = element("p", "caption-text");
  if (item.caption) caption.textContent = item.caption;
  else {
    caption.classList.add("missing-copy");
    caption.textContent = "Legenda não cadastrada.";
  }
  section.append(heading, caption);
  return section;
}

function parseHashtags(value) {
  return value
    .split(/[\s,]+/)
    .map((tag) => tag.trim())
    .filter((tag) => tag.length > 1)
    .map((tag) => tag.startsWith("#") ? tag : "#" + tag.replace(/^#+/, ""));
}

function makeHashtagsSection(item) {
  const section = element("section", "text-section");
  const heading = element("div", "section-heading");
  heading.append(element("h3", "", "Hashtags"));
  const input = element("input", "hashtags-input");
  input.type = "text";
  input.maxLength = 2000;
  input.value = (item.hashtags || []).join(" ");
  input.placeholder = "Adicione hashtags separadas por espaço";
  input.setAttribute("aria-label", "Hashtags de " + (item.title || item.id));

  const row = element("div", "hashtags-row");
  const copyButton = button("Copiar hashtags", "button-copy", () => {
    copyText(parseHashtags(input.value).join(" "), item.id, "Hashtags copiadas.");
  });
  copyButton.disabled = !item.hashtags?.length && !input.value.trim();
  input.addEventListener("input", () => {
    copyButton.disabled = !parseHashtags(input.value).length;
  });
  const saveButton = button("Salvar", "button-secondary", () => saveHashtags(item, input));
  row.append(input, saveButton, copyButton);
  section.append(heading, row);
  return section;
}

function makeActions(item) {
  const panel = element("aside", "actions-panel");
  panel.append(element("h3", "", "Publicação"));

  if (!item.sourceAvailable) {
    panel.append(
      element("p", "action-note", "Os arquivos originais não estão nesta pasta. Recupere-os para enviar o pacote."),
    );
  } else if (!catalog.cloudAvailable) {
    panel.append(element("p", "action-note", "Monte o iCloud Drive neste Mac para enviar os arquivos."));
  } else {
    panel.append(
      element(
        "p",
        "action-note",
        item.exported
          ? "Já existe uma cópia em iCloud Drive/Nookly/Carrosséis."
          : "Será copiada a versão " + item.sourceVersion + " com os slides PNG e legenda.txt.",
      ),
    );
  }

  const publishButton = button(
    item.publicationStatus === "published" ? "Marcar como não publicado" : "Marcar como publicado",
    "button-secondary",
    () => togglePublication(item),
  );
  panel.append(publishButton);

  const exportButton = button(
    item.exported ? "Atualizar cópia no iCloud" : "Copiar pacote para o iCloud",
    "button-primary",
    () => exportCarousel(item),
  );
  exportButton.disabled = !item.sourceAvailable || !catalog.cloudAvailable;
  panel.append(exportButton);

  const copyTextButton = button("Copiar legenda e hashtags", "button-copy", () => {
    copyCompleteText(item.id);
  });
  panel.append(copyTextButton);

  if (item.viewer && item.sourceDirectoryExists) {
    const viewer = element("a", "text-link", "Ver carrossel");
    viewer.href = "/files/" + encodePath(item.viewer);
    viewer.target = "_blank";
    viewer.rel = "noreferrer";
    panel.append(viewer);
  }

  const feedback = element("p", "item-feedback");
  feedback.id = "feedback-" + item.id;
  feedback.setAttribute("role", "status");
  feedback.setAttribute("aria-live", "polite");
  panel.append(feedback);

  panel.append(
    button("Excluir carrossel e arquivos", "button-delete", () => openDeleteDialog(item)),
  );
  return panel;
}

function renderCarousel(item) {
  const card = element("article", "carousel-card");
  const details = document.createElement("details");
  details.dataset.id = item.id;
  details.open = openCarousels.has(item.id);
  details.addEventListener("toggle", () => {
    if (details.open) openCarousels.add(item.id);
    else openCarousels.delete(item.id);
  });

  const summary = makeSummary(item);
  const content = element("div", "details-panel");
  const textContent = element("div", "text-content");
  textContent.append(makeCaptionSection(item), makeHashtagsSection(item));
  content.append(textContent, makeActions(item));
  details.append(summary, content);
  card.append(details);
  return card;
}

function render() {
  if (!catalog) return;
  const items = catalog.carousels || [];
  const filtered = filteredCarousels();
  updateOverview(items);
  loadingState.hidden = true;
  errorState.hidden = true;
  emptyState.hidden = items.length > 0;
  noResultsState.hidden = items.length === 0 || filtered.length > 0;
  list.replaceChildren(...filtered.map(renderCarousel));

  const filters = [...document.querySelectorAll("[data-filter]")];
  filters.forEach((filter) => {
    const selected = filter.dataset.filter === activeFilter;
    filter.classList.toggle("is-selected", selected);
    filter.setAttribute("aria-pressed", String(selected));
  });
}

function setItemFeedback(id, message, isError) {
  const target = document.querySelector("#feedback-" + CSS.escape(id));
  if (!target) return;
  target.textContent = message;
  target.classList.toggle("is-error", Boolean(isError));
}

async function copyText(value, id, successMessage) {
  if (!value) {
    setItemFeedback(id, "Não há texto para copiar.", true);
    return;
  }
  try {
    await navigator.clipboard.writeText(value);
    setItemFeedback(id, successMessage, false);
  } catch {
    setItemFeedback(id, "Não consegui copiar. Permita o acesso à área de transferência e tente de novo.", true);
  }
}

function copyCompleteText(id) {
  const card = document.querySelector('[data-id="' + CSS.escape(id) + '"]');
  if (!card) return;
  const item = catalog.carousels.find((carousel) => carousel.id === id);
  const hashtags = parseHashtags(card.querySelector(".hashtags-input").value).join(" ");
  const text = [item.caption || "", hashtags].filter(Boolean).join("\n\n");
  copyText(text, id, "Legenda e hashtags copiadas.");
}

async function saveHashtags(item, input) {
  const hashtags = parseHashtags(input.value);
  try {
    catalog = await request("/api/carousels/" + encodeURIComponent(item.id) + "/hashtags", "PATCH", {
      hashtags,
      revision: catalog.revision,
    });
    render();
    setItemFeedback(item.id, "Hashtags salvas.", false);
  } catch (error) {
    showMutationError(error, item.id);
  }
}

async function togglePublication(item) {
  const published = item.publicationStatus !== "published";
  try {
    catalog = await request(
      "/api/carousels/" + encodeURIComponent(item.id) + "/publication",
      "PATCH",
      { published, revision: catalog.revision },
    );
    render();
    setItemFeedback(
      item.id,
      published ? "Marcado como publicado." : "Marcado como não publicado.",
      false,
    );
  } catch (error) {
    showMutationError(error, item.id);
  }
}

async function exportCarousel(item) {
  let replace = false;
  if (item.exported) {
    replace = window.confirm(
      "Já existe uma cópia no iCloud Drive. Substituí-la? A cópia atual poderá ser recuperada pelo Lixo do macOS.",
    );
    if (!replace) return;
  }

  const card = document.querySelector('[data-id="' + CSS.escape(item.id) + '"]');
  const exportButton = card?.querySelector(".actions-panel .button-primary");
  if (exportButton) exportButton.disabled = true;
  setItemFeedback(item.id, "Copiando pacote para a pasta local do iCloud…", false);
  try {
    const result = await request(
      "/api/carousels/" + encodeURIComponent(item.id) + "/export",
      "POST",
      { replace, revision: catalog.revision },
    );
    catalog = result;
    render();
    const exported = result.exportResult;
    if (exported.partial) {
      setItemFeedback(
        item.id,
        exported.copiedSlides.length + " de " + exported.expectedSlides +
          " slides copiados. Confira os arquivos originais e tente atualizar a cópia.",
        true,
      );
    } else {
      setItemFeedback(
        item.id,
        "Pacote copiado para o iCloud Drive. O macOS fará a sincronização.",
        false,
      );
    }
  } catch (error) {
    showMutationError(error, item.id);
  } finally {
    const currentCard = document.querySelector('[data-id="' + CSS.escape(item.id) + '"]');
    const currentButton = currentCard?.querySelector(".actions-panel .button-primary");
    if (currentButton) {
      currentButton.disabled = !item.sourceAvailable || !catalog.cloudAvailable;
    }
  }
}

function openDeleteDialog(item) {
  deleteTarget = item;
  deleteMessage.textContent =
    "“" + (item.title || item.id) + "” será removido do catálogo, da galeria e da pasta de origem.";
  const feedback = document.querySelector("#delete-feedback");
  feedback.textContent = "";
  feedback.classList.remove("is-error");
  deleteDialog.showModal();
}

async function confirmDelete() {
  if (!deleteTarget) return;
  confirmDeleteButton.disabled = true;
  const item = deleteTarget;
  try {
    const result = await request("/api/carousels/" + encodeURIComponent(item.id), "DELETE", {
      revision: catalog.revision,
    });
    catalog = result;
    deleteDialog.close();
    deleteTarget = null;
    render();
    showNotice(
      "“" + (result.deletion?.title || item.title) +
        "” e a cópia do iCloud foram movidos para o Lixo do macOS. Você pode recuperá-los pelo Finder.",
      "success",
    );
  } catch (error) {
    const feedback = document.querySelector("#delete-feedback");
    feedback.textContent = error.message;
    feedback.classList.add("is-error");
    if (error.code === "catalog_changed") {
    loadCatalog().then(() => {
        feedback.textContent = "O catálogo mudou fora do painel. Revise os dados e confirme de novo.";
      });
    }
  } finally {
    confirmDeleteButton.disabled = false;
  }
}

function showMutationError(error, id) {
  if (error.code === "catalog_changed") {
    loadCatalog().then(() => showNotice(error.message, "warning"));
    return;
  }
  if (id) setItemFeedback(id, error.message, true);
  else showNotice(error.message, "error");
}

document.querySelector("#search-input").addEventListener("input", (event) => {
  query = event.currentTarget.value;
  render();
});

document.querySelector(".filters").addEventListener("click", (event) => {
  const filter = event.target.closest("[data-filter]");
  if (!filter) return;
  activeFilter = filter.dataset.filter;
  render();
});

document.querySelector("#clear-filters-button").addEventListener("click", () => {
  activeFilter = "all";
  query = "";
  document.querySelector("#search-input").value = "";
  render();
});

refreshButton.addEventListener("click", loadCatalog);
document.querySelector("#retry-button").addEventListener("click", loadCatalog);
confirmDeleteButton.addEventListener("click", confirmDelete);
deleteDialog.addEventListener("close", () => {
  deleteTarget = null;
});

loadCatalog();
