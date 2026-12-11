import { generateAll } from "./password";
import { copyTextToClipboard } from "./clipboard";
import { scheduleButtonReset } from "./button-reset";
import { generateUsernames } from "./username";
import { generateComplexPassword, DEFAULT_LENGTH, CHARS as CHARSET_UPPER_LOWER_DIGIT } from "./password";

const COPY_ICON = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M3.5 10.5h-1a1.5 1.5 0 0 1-1.5-1.5v-6a1.5 1.5 0 0 1 1.5-1.5h6a1.5 1.5 0 0 1 1.5 1.5v1"/></svg>`;

/** Duration before the copy button auto-resets after a successful copy. */
export const COPY_BUTTON_RESET_MS = 1500;

const CHECK_ICON = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8.5l3.5 3.5 6.5-8"/></svg>`;

const DEFAULT_COPY_LABEL = "Copy password";
const COPIED_COPY_LABEL = "Password copied";
const ERROR_COPY_LABEL = "Copy failed";
const COPY_ALL_LABEL = "Copy all";


const USERNAME_COUNT = 10;

let lastPasswords: string[] = [];
let lastUsernames: string[] = [];

// Category definitions for complex password generation
const CATEGORY_DEFS: { id: string; label: string; chars: string }[] = [
  { id: "upper", label: "Uppercase (A-Z)", chars: CHARSET_UPPER_LOWER_DIGIT.substring(0, 26) },
  { id: "lower", label: "Lowercase (a-z)", chars: CHARSET_UPPER_LOWER_DIGIT.substring(26, 52) },
  { id: "digits", label: "Digits (0-9)", chars: CHARSET_UPPER_LOWER_DIGIT.substring(52) },
];

const statusEl = document.getElementById("status") as HTMLParagraphElement;
if (statusEl) statusEl.setAttribute("role", "status");

const srStatusEl = document.getElementById("sr-status") as HTMLDivElement;
if (srStatusEl) srStatusEl.setAttribute("role", "status");

function announceStatus(message: string, isError?: boolean): void {
  if (statusEl) {
    statusEl.textContent = message;
    if (isError) {
      statusEl.style.color = "var(--error-color, #e74c3c)";
    } else {
      statusEl.style.color = "";
    }
  }
  if (srStatusEl) srStatusEl.textContent = message;
}

function resetButtonState(btn: HTMLButtonElement, label: string): void {
  btn.innerHTML = COPY_ICON;
  btn.classList.remove("copied", "error");
  btn.title = label;
  btn.setAttribute("aria-label", label);
}

async function copyToClipboard(text: string, btn: HTMLButtonElement, label: string, successMsg?: string, successTitle?: string): Promise<void> {
  const copied = await copyTextToClipboard(navigator.clipboard, text);

  if (copied) {
    btn.innerHTML = CHECK_ICON;
    btn.classList.remove("error");
    btn.classList.add("copied");
    btn.setAttribute("aria-label", COPIED_COPY_LABEL);
    if (successTitle !== undefined) btn.title = successTitle;
    announceStatus(successMsg ?? `Copied ${text.length} characters to clipboard.`);

    scheduleButtonReset(btn, COPY_BUTTON_RESET_MS, () => {
      resetButtonState(btn, label);
    });
    return;
  }

  btn.innerHTML = COPY_ICON;
  btn.classList.remove("copied");
  btn.classList.add("error");
  btn.title = "Clipboard access unavailable or denied";
  btn.setAttribute("aria-label", ERROR_COPY_LABEL);
  announceStatus("Copy failed. Clipboard access unavailable or denied.", true);

  scheduleButtonReset(btn, 2000, () => {
    resetButtonState(btn, label);
  });
}



function renderRows(container: HTMLDivElement, values: string[], baseLabel: string = DEFAULT_COPY_LABEL, labels?: string[], successTitle?: string): void {
  container.innerHTML = "";
  container.setAttribute("role", "list");

  values.forEach((value, index) => {
    const len = value.length;

    const row = document.createElement("div");
    row.className = "row";
    row.setAttribute("role", "listitem");

    if (labels && labels.length === values.length) {
      const catLabel = document.createElement("span");
      catLabel.className = "cat-label";
      catLabel.textContent = labels[index] ?? "";
      row.appendChild(catLabel);
    }

    const lenSpan = document.createElement("span");
    lenSpan.className = "len";
    lenSpan.textContent = String(len);
    lenSpan.title = `${len} characters`;
    lenSpan.setAttribute("aria-label", `${len} characters`);

    const code = document.createElement("code");
    code.textContent = value;
    code.title = value;
    code.style.userSelect = "all";

    const btn = document.createElement("button");
    btn.className = "copy-btn";
    btn.type = "button";
    btn.innerHTML = COPY_ICON;
    btn.setAttribute("aria-label", `${baseLabel} (${len} characters)`);
    btn.title = `${baseLabel} (${len} characters)`;
    btn.onclick = () => copyToClipboard(value, btn, `${baseLabel} (${len} characters)`, undefined, successTitle);

    row.appendChild(lenSpan);
    row.appendChild(code);
    row.appendChild(btn);
    container.appendChild(row);
  });
}

function getSelectedCategories(): string[][] {
  const categories: string[][] = [];
  for (const def of CATEGORY_DEFS) {
    const cb = document.getElementById(`cat-${def.id}`) as HTMLInputElement;
    if (cb?.checked && def.chars.length > 0) {
      categories.push([def.chars]);
    }
  }
  return categories;
}

function generate(): void {
  try {
    const passwordContainer = document.getElementById("passwords") as HTMLDivElement;
    const usernameContainer = document.getElementById("usernames") as HTMLDivElement;

    const categories = getSelectedCategories();
    const options = { ambiguityFree: true };
    let passwords: string[];
    let labels: string[] | undefined = undefined;

    if (categories.length > 0) {
      // Complex mode: generate one password per category for direct copy-paste,
      // plus the combined complex password. When only one category is selected,
      // the per-category password equals the combined result — skip it to avoid
      // rendering duplicate output.
      const complexLen = DEFAULT_LENGTH;
      if (categories.length === 1) {
        passwords = [generateComplexPassword(complexLen, categories, options)].filter(pw => pw.length > 0);
      } else {
        const categoryPasswords = categories.map(cat => generateComplexPassword(complexLen, [cat], options));
        const combined = generateComplexPassword(complexLen, categories, options);
        passwords = [...categoryPasswords, combined].filter(pw => pw.length > 0);
        labels = [
          ...categories.map(cat => CATEGORY_DEFS.find(d => d.chars === cat[0])?.label ?? "Custom"),
          "Combined",
        ];
      }
    } else {
      passwords = generateAll(1, options);
    }

    const usernames = generateUsernames(USERNAME_COUNT);

    renderRows(passwordContainer, passwords, DEFAULT_COPY_LABEL, labels, COPIED_COPY_LABEL);
    renderRows(usernameContainer, usernames, "Copy username", undefined, "Username copied");

    lastPasswords = passwords;
    lastUsernames = usernames;

    if (categories.length > 0) {
      const catNames = categories.map(cat => CATEGORY_DEFS.find(d => d.chars === cat[0])?.label ?? "Custom");
      announceStatus(`Generated ${passwords.length} complex passwords using ${catNames.join(", ")} and ${usernames.length} usernames.`);
    } else {
      announceStatus(`Generated ${passwords.length} new passwords and ${usernames.length} usernames.`);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Generation failed.";
    announceStatus(message, true);
  }
}

document.getElementById("regenerate")?.addEventListener("click", generate);
document.getElementById("copy-all")?.addEventListener("click", () => {
  const btn = document.getElementById("copy-all") as HTMLButtonElement | null;
  if (!btn) return;
  const all = [...lastPasswords, ...lastUsernames].join("\n");
  const itemCount = lastPasswords.length + lastUsernames.length;
  void copyToClipboard(all, btn, COPY_ALL_LABEL, `Copied ${itemCount} items (${all.length} characters) to clipboard.`, `Copied ${itemCount} items`);
});
for (const def of CATEGORY_DEFS) {
  const catCheckbox = document.getElementById(`cat-${def.id}`) as HTMLInputElement | null;
  catCheckbox?.addEventListener("change", generate);
}
generate();
