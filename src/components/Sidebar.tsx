import { motion } from "framer-motion";
import {
  Check,
  CloudOff,
  FolderPlus,
  LibraryBig,
  Plus,
  Settings2,
  SlidersHorizontal,
} from "lucide-react";
import type {
  AppSettings,
  AppView,
  Project,
  ProviderInfo,
  SettingsSection,
} from "../lib/types";
import { formatDuration, estimateProjectMs } from "../lib/utils";
import { BrandMark } from "./BrandMark";

interface SidebarProps {
  projects: Project[];
  activeId: string | null;
  view: AppView;
  settings: AppSettings;
  catalog: ProviderInfo[];
  saveState: "saved" | "saving" | "dirty" | "error";
  updateAvailable: boolean;
  version: string;
  onSelectProject: (id: string) => void;
  onLibrary: () => void;
  onNewProject: () => void;
  onOpenSettings: (section?: SettingsSection) => void;
}

const accentClass: Record<string, string> = {
  clay: "is-clay",
  pine: "is-pine",
  slate: "is-slate",
  amber: "is-amber",
};

export function Sidebar({
  projects,
  activeId,
  view,
  settings,
  catalog,
  saveState,
  updateAvailable,
  version,
  onSelectProject,
  onLibrary,
  onNewProject,
  onOpenSettings,
}: SidebarProps) {
  const active = projects.find((project) => project.id === activeId);
  const provider = active
    ? catalog.find((item) => item.id === active.settings.providerId)
    : null;
  const providerConfig = settings.providers.find(
    (item) => item.id === active?.settings.providerId,
  );
  const configured = active?.settings.providerId === "edge" || Boolean(providerConfig?.apiKey);

  return (
    <aside className="sp-sidebar">
      <div className="sp-sidebar__grain" aria-hidden />
      <button className="sp-brand" onClick={onLibrary} aria-label="返回项目库">
        <BrandMark size={36} />
        <span className="sp-brand__copy">
          <span className="sp-brand__cn">声页</span>
          <span className="sp-brand__en">SOUNDPAGE</span>
        </span>
      </button>

      <div className="sp-sidebar__nav">
        <button
          className={`sp-side-nav ${view === "library" ? "is-active" : ""}`}
          onClick={onLibrary}
        >
          <LibraryBig size={15} strokeWidth={1.7} />
          <span>项目库</span>
          <span className="sp-side-nav__count">{projects.length}</span>
        </button>
        <button className="sp-side-nav" onClick={onNewProject}>
          <FolderPlus size={15} strokeWidth={1.7} />
          <span>新建听力项目</span>
          <Plus size={13} className="sp-side-nav__trail" />
        </button>
        <button
          className={`sp-side-nav ${view === "settings" ? "is-active" : ""}`}
          onClick={() => onOpenSettings()}
        >
          <Settings2 size={15} strokeWidth={1.7} />
          <span>设置</span>
          {updateAvailable ? (
            <span className="sp-side-nav__update-dot" title="有新版本" />
          ) : null}
        </button>
      </div>

      <div className="sp-sidebar__section-head">
        <span>最近编辑</span>
        <span className="sp-sidebar__section-count">{projects.length.toString().padStart(2, "0")}</span>
      </div>

      <div className="sp-project-list">
        {projects.slice(0, 6).map((project) => {
          const isActive = project.id === activeId && view === "workspace";
          return (
            <button
              key={project.id}
              className={`sp-project-item ${isActive ? "is-active" : ""} ${
                accentClass[project.accent] ?? "is-clay"
              }`}
              onClick={() => onSelectProject(project.id)}
              title={project.title}
            >
              <span className="sp-project-item__spine" />
              <span className="sp-project-item__body">
                <span className="sp-project-item__title">{project.title}</span>
                <span className="sp-project-item__meta">
                  {project.lines.length} 句 · {formatDuration(estimateProjectMs(project))}
                </span>
              </span>
              {isActive ? (
                <motion.span
                  layoutId="sidebar-active-dot"
                  className="sp-project-item__dot"
                  transition={{ type: "spring", stiffness: 480, damping: 35 }}
                />
              ) : null}
            </button>
          );
        })}
        {projects.length > 6 ? (
          <button className="sp-project-more" onClick={onLibrary}>
            查看全部 {projects.length} 个项目
          </button>
        ) : null}
      </div>

      <div className="sp-sidebar__spacer" />

      <div className="sp-sidebar__status">
        <div className="sp-sidebar__status-head">
          <span>当前声音</span>
          <button onClick={() => onOpenSettings("providers")} aria-label="声音设置">
            <SlidersHorizontal size={13} />
          </button>
        </div>
        <div className="sp-provider-chip">
          <span className="sp-provider-chip__stamp">{provider?.shortName ?? "EDGE"}</span>
          <span className="sp-provider-chip__copy">
            <strong>{provider?.name ?? "Microsoft Edge TTS"}</strong>
            <span>
              <i className={`sp-dot ${configured ? "is-on" : "is-off"}`} />
              {configured ? "连接已就绪" : "等待配置密钥"}
            </span>
          </span>
        </div>
        <button className="sp-settings-link" onClick={() => onOpenSettings("providers")}>
          <Settings2 size={14} strokeWidth={1.7} />
          <span>语音与接口设置</span>
        </button>
      </div>

      <footer className="sp-sidebar__footer">
        <span className={`sp-save-state is-${saveState}`}>
          {saveState === "saved" ? (
            <>
              <Check size={12} strokeWidth={2.2} /> 工程已存于本机
            </>
          ) : saveState === "saving" ? (
            <>
              <span className="sp-save-state__pulse" /> 正在保存
            </>
          ) : saveState === "dirty" ? (
            <>
              <span className="sp-save-state__dot" /> 有未保存改动
            </>
          ) : (
            <>
              <CloudOff size={12} /> 保存失败
            </>
          )}
        </span>
        <span className="sp-sidebar__version">v{version} · LOCAL</span>
      </footer>
    </aside>
  );
}
