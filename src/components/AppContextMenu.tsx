import {
  BookOpen,
  Bold,
  CheckSquare,
  Clipboard,
  Copy,
  Gauge,
  Languages,
  Repeat,
  Timer,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useToast } from "./ui";

interface MenuState {
  x: number;
  y: number;
  target: HTMLElement | null;
  editable: boolean;
  selection: string;
}

function isEditable(target: HTMLElement | null): boolean {
  if (!target) return false;
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target.isContentEditable
  );
}

function selectionOf(target: HTMLElement | null): string {
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement
  ) {
    const start = target.selectionStart ?? 0;
    const end = target.selectionEnd ?? 0;
    return target.value.slice(start, end);
  }
  return window.getSelection()?.toString() ?? "";
}

export function AppContextMenu() {
  const { showToast } = useToast();
  const [menu, setMenu] = useState<MenuState | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const lineTarget =
    menu?.target instanceof HTMLTextAreaElement &&
    menu.target.dataset.lineId
      ? menu.target
      : null;
  const lineStart = lineTarget?.selectionStart ?? 0;
  const lineEnd = lineTarget?.selectionEnd ?? 0;
  const lineSelection = lineEnd > lineStart;
  const lineLength = lineTarget?.value.length ?? 0;

  useEffect(() => {
    const open = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      event.preventDefault();
      const width = 226;
      const height = (
        target instanceof HTMLTextAreaElement && target.dataset.lineId ? 430 : 168
      );
      setMenu({
        x: Math.min(event.clientX, window.innerWidth - width - 8),
        y: Math.min(event.clientY, window.innerHeight - height - 8),
        target,
        editable: isEditable(target),
        selection: selectionOf(target),
      });
    };
    const dismiss = (event: PointerEvent) => {
      if (menuRef.current?.contains(event.target as Node)) return;
      setMenu(null);
    };
    const close = () => setMenu(null);
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenu(null);
    };
    window.addEventListener("contextmenu", open);
    window.addEventListener("pointerdown", dismiss);
    window.addEventListener("blur", close);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("contextmenu", open);
      window.removeEventListener("pointerdown", dismiss);
      window.removeEventListener("blur", close);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("keydown", key);
    };
  }, []);

  const focusTarget = () => {
    menu?.target?.focus();
  };

  const copy = async () => {
    if (!menu) return;
    const text = menu.selection || selectionOf(menu.target);
    if (!text) {
      setMenu(null);
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      showToast("已复制。");
    } catch {
      document.execCommand("copy");
      showToast("已复制。");
    }
    setMenu(null);
  };

  const paste = async () => {
    if (!menu?.editable) return;
    focusTarget();
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        document.execCommand("insertText", false, text);
      }
      setMenu(null);
    } catch {
      try {
        document.execCommand("paste");
      } catch {
        showToast("无法读取剪贴板，请使用 Ctrl+V。", "error");
      }
      setMenu(null);
    }
  };

  const selectAll = () => {
    if (!menu) return;
    if (
      menu.target instanceof HTMLInputElement ||
      menu.target instanceof HTMLTextAreaElement
    ) {
      menu.target.focus();
      menu.target.select();
    } else {
      document.execCommand("selectAll");
    }
    setMenu(null);
  };

  const addSsml = (kind: string, start: number, end: number) => {
    if (!lineTarget?.dataset.lineId) return;
    window.dispatchEvent(
      new CustomEvent("soundpage:add-ssml", {
        detail: {
          lineId: lineTarget.dataset.lineId,
          kind,
          start,
          end,
        },
      }),
    );
    setMenu(null);
  };

  if (!menu) return null;

  return createPortal(
    <div
      ref={menuRef}
      className="sp-context-menu"
      style={{ left: menu.x, top: menu.y }}
      role="menu"
      onContextMenu={(event) => event.preventDefault()}
    >
      <div className="sp-context-menu__head">
        <span>{menu.editable ? "编辑文本" : "页面"}</span>
        <button type="button" onClick={() => setMenu(null)} aria-label="关闭右键菜单">
          <X size={11} />
        </button>
      </div>
      <button
        type="button"
        role="menuitem"
        disabled={!menu.selection}
        onClick={() => void copy()}
      >
        <Copy size={13} />
        <span>复制</span>
        <kbd>Ctrl+C</kbd>
      </button>
      <button
        type="button"
        role="menuitem"
        disabled={!menu.editable}
        onClick={() => void paste()}
      >
        <Clipboard size={13} />
        <span>粘贴</span>
        <kbd>Ctrl+V</kbd>
      </button>
      <button
        type="button"
        role="menuitem"
        disabled={!menu.editable && !menu.selection}
        onClick={selectAll}
      >
        <CheckSquare size={13} />
        <span>全选</span>
        <kbd>Ctrl+A</kbd>
      </button>

      {lineTarget ? (
        <>
          <div className="sp-context-menu__label">视觉 SSML · 插入小方块</div>
          <button
            type="button"
            role="menuitem"
            onClick={() => addSsml("break", lineStart, lineStart)}
          >
            <Timer size={13} />
            <span>停顿</span>
            <kbd>cursor</kbd>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() =>
              addSsml("prosody", lineSelection ? lineStart : 0, lineSelection ? lineEnd : lineLength)
            }
          >
            <Gauge size={13} />
            <span>语速 / 音高</span>
            <kbd>选区</kbd>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={!lineSelection}
            onClick={() => addSsml("emphasis", lineStart, lineEnd)}
          >
            <Bold size={13} />
            <span>强调</span>
            <kbd>选区</kbd>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={!lineSelection}
            onClick={() => addSsml("sayAs", lineStart, lineEnd)}
          >
            <BookOpen size={13} />
            <span>读法</span>
            <kbd>选区</kbd>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={!lineSelection}
            onClick={() => addSsml("sub", lineStart, lineEnd)}
          >
            <Repeat size={13} />
            <span>替换读法</span>
            <kbd>选区</kbd>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={!lineSelection}
            onClick={() => addSsml("phoneme", lineStart, lineEnd)}
          >
            <Languages size={13} />
            <span>读音 / 音素</span>
            <kbd>Qwen</kbd>
          </button>
        </>
      ) : null}
    </div>,
    document.body,
  );
}
