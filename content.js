function getPageInfo() {
  const path = window.location.pathname;
  const isIssue = /^\/[^/]+\/[^/]+\/issues\/\d+/.test(path);
  const isPR = /^\/[^/]+\/[^/]+\/pull\/\d+/.test(path);

  if (!isIssue && !isPR) return null;

  // Try multiple selectors for the title, from most to least specific
  const titleSelectors = [
    ".gh-header-title .js-issue-title",
    ".gh-header-title bdi",
    "h1 .js-issue-title",
    "h1 bdi",
    "[data-testid='issue-title']",
    ".markdown-title",
  ];

  let title = "";
  for (const sel of titleSelectors) {
    const el = document.querySelector(sel);
    if (el && el.textContent.trim()) {
      title = el.textContent.trim();
      break;
    }
  }

  // Fallback: extract from page title ("Title · Issue #123 · owner/repo")
  if (!title) {
    const pageTitle = document.title;
    const match = pageTitle.match(/^(.+?)\s*·\s*(?:Issue|Pull Request)/);
    if (match) title = match[1].trim();
  }

  const url = window.location.href;
  const [, owner, repo] = path.match(/^\/([^/]+)\/([^/]+)/) || [];
  const type = isIssue ? "issue" : "PR";

  return { title, url, owner, repo, type, isIssue, isPR };
}

function buildNewIssueURL(info) {
  const title = `Follow-up to "${info.title}"`;
  const body = `Follow-up to ${info.type === "issue" ? "issue" : "PR"}: ${info.url}`;
  return `https://github.com/${info.owner}/${info.repo}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
}

function createFollowUpButton(info) {
  const btn = document.createElement("a");
  btn.href = buildNewIssueURL(info);
  btn.className = "followup-btn";
  btn.setAttribute("data-followup-btn", "true");
  btn.textContent = "Follow-up issue";
  return btn;
}

// Find an element by its visible text content, scoped to a container
function findByText(selector, text, scope = document) {
  for (const el of scope.querySelectorAll(selector)) {
    if (el.textContent.trim().toLowerCase() === text.toLowerCase()) {
      return el;
    }
  }
  return null;
}

// Get the main content area, excluding the site-wide header/nav
function getContentArea() {
  return (
    document.querySelector("#repo-content-turbo-frame") ||
    document.querySelector("[data-turbo-frame='repo-content-turbo-frame']") ||
    document.querySelector(".repository-content") ||
    document.querySelector("#js-repo-pjax-container") ||
    document.querySelector("main") ||
    document.querySelector('[role="main"]') ||
    document.body
  );
}

// Find a visible element - one that has a non-zero bounding rect
function findVisible(elements) {
  for (const el of elements) {
    const rect = el.getBoundingClientRect();
    if (rect.height > 0 && rect.width > 0) return el;
  }
  return null;
}

function findInjectionPoint() {
  const content = getContentArea();

  // Strategy 1: gh-header-actions (classic GitHub layout)
  const headerActions = content.querySelector(".gh-header-actions");
  if (headerActions) return { anchor: headerActions, position: "prepend" };

  // Strategy 2: New GitHub PageHeader Actions area (issues + PRs)
  const phActions = findVisible(
    content.querySelectorAll('[data-component="PH_Actions"]')
  );
  if (phActions) return { anchor: phActions, position: "prepend" };

  // Strategy 3: Find the visible Edit button via data-testid
  const editButtons = content.querySelectorAll(
    '[data-testid="edit-issue-title-button"]'
  );
  const visibleEdit = findVisible(editButtons);
  if (visibleEdit) return { anchor: visibleEdit, position: "before" };

  // Strategy 4: Place after the visible h1 title as last resort
  const h1 = content.querySelector('h1[data-component="PH_Title"]') ||
    content.querySelector("h1");
  if (h1) return { anchor: h1, position: "after" };

  return null;
}

function injectButton() {
  if (document.querySelector("[data-followup-btn]")) return;

  const info = getPageInfo();
  if (!info) return;

  const injection = findInjectionPoint();
  if (!injection) return;

  const btn = createFollowUpButton(info);

  switch (injection.position) {
    case "before":
      injection.anchor.parentElement.insertBefore(btn, injection.anchor);
      break;
    case "prepend":
      injection.anchor.prepend(btn);
      break;
    case "after":
      injection.anchor.parentElement.insertBefore(
        btn,
        injection.anchor.nextSibling
      );
      break;
  }
}

// Run on initial load (with slight delay to let GitHub's JS render)
setTimeout(injectButton, 500);

// Re-inject on DOM changes (GitHub uses Turbo/pjax for navigation)
let debounceTimer;
const observer = new MutationObserver(() => {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    if (!document.querySelector("[data-followup-btn]")) {
      injectButton();
    }
  }, 300);
});
observer.observe(document.body, { childList: true, subtree: true });

// Also handle Turbo navigation events
document.addEventListener("turbo:load", () => {
  setTimeout(injectButton, 500);
});
