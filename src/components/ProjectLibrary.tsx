import { motion } from "framer-motion";
import {
  ArrowUpRight,
  CalendarDays,
  Copy,
  FileAudio,
  FolderPlus,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { useMemo, useState } from "react";
import type { AppSettings, Project, ProviderInfo } from "../lib/types";
import {
  activeProviderConfigured,
  cn,
  estimateProjectMs,
  formatDate,
  formatDuration,
} from "../lib/utils";
import { CountUp } from "../amicro/CountUp";
import { FadeUp } from "../amicro/FadeUp";
import { Stagger, StaggerItem } from "../amicro/Stagger";
import { Waveform } from "./Waveform";
import { Button, EmptyState, IconButton } from "./ui";

interface ProjectLibraryProps {
  projects: Project[];
  settings: AppSettings;
  catalog: ProviderInfo[];
  onOpenProject: (id: string) => void;
  onNewProject: () => void;
  onDuplicateProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
}

const accentClass: Record<string, string> = {
  clay: "is-clay",
  pine: "is-pine",
  slate: "is-slate",
  amber: "is-amber",
};

const modeLabel = (project: Project) =>
  project.settings.mode === "dialogue" ? "男女对话" : "单人朗读";

export function ProjectLibrary({
  projects,
  settings,
  catalog,
  onOpenProject,
  onNewProject,
  onDuplicateProject,
  onDeleteProject,
}: ProjectLibraryProps) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return projects;
    return projects.filter((project) =>
      [project.title, project.subtitle, project.unit, project.level]
        .join(" ")
        .toLowerCase()
        .includes(normalized),
    );
  }, [projects, query]);

  const totalLines = projects.reduce((sum, project) => sum + project.lines.length, 0);
  const totalDuration = projects.reduce((sum, project) => sum + estimateProjectMs(project), 0);
  const configuredProviders = settings.providers.filter(
    (provider) => provider.id === "edge" || provider.apiKey.trim().length > 0,
  ).length;

  return (
    <div className="sp-library">
      <FadeUp duration={0.55} yOffset={14}>
        <header className="sp-library__header">
          <div className="sp-library__title-block">
            <span className="sp-eyebrow">LIBRARY · 本机项目</span>
            <h1>项目库</h1>
            <p>把脚本、声音与停顿留在同一个工程里。每一个项目，都是一份可以直接进考场的听力材料。</p>
          </div>
          <Button variant="primary" size="lg" icon={FolderPlus} onClick={onNewProject}>
            新建项目
          </Button>
        </header>
      </FadeUp>

      <FadeUp delay={0.08} yOffset={12}>
        <div className="sp-library__stats">
          <div className="sp-stat">
            <span>PROJECTS</span>
            <strong>
              <CountUp value={projects.length} />
            </strong>
            <em>个听力工程</em>
          </div>
          <div className="sp-stat">
            <span>LINES</span>
            <strong>
              <CountUp value={totalLines} />
            </strong>
            <em>句台词已编排</em>
          </div>
          <div className="sp-stat">
            <span>RUNTIME</span>
            <strong>{formatDuration(totalDuration)}</strong>
            <em>预计总时长</em>
          </div>
          <div className="sp-stat">
            <span>ENGINES</span>
            <strong>
              <CountUp value={configuredProviders} />
              <small> / {catalog.length}</small>
            </strong>
            <em>个引擎已就绪</em>
          </div>
        </div>
      </FadeUp>

      <div className="sp-library__toolbar">
        <div className="sp-search">
          <Search size={14} strokeWidth={1.8} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索教材、单元或标题"
            aria-label="搜索项目"
          />
          {query ? (
            <button type="button" onClick={() => setQuery("")}>
              清除
            </button>
          ) : null}
        </div>
        <span className="sp-library__count">
          {filtered.length} / {projects.length} 个项目
        </span>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={FileAudio}
          title={query ? "没有匹配的项目" : "还没有听力项目"}
          description={
            query ? "换一个标题或单元关键词试试。" : "从一段对话开始，先把脚本写下来，声音随后就到。"
          }
          action={
            query ? (
              <Button variant="secondary" onClick={() => setQuery("")}>
                清除搜索
              </Button>
            ) : (
              <Button variant="primary" icon={FolderPlus} onClick={onNewProject}>
                新建第一个项目
              </Button>
            )
          }
        />
      ) : (
        <Stagger className="sp-project-grid" stagger={0.055}>
          {filtered.map((project, index) => {
            const provider = catalog.find((item) => item.id === project.settings.providerId);
            const configured = activeProviderConfigured(
              project.settings.providerId,
              settings.providers,
            );
            return (
              <StaggerItem key={project.id}>
                <motion.article
                  className={cn(
                    "sp-project-card",
                    accentClass[project.accent] ?? "is-clay",
                  )}
                  whileHover={{ y: -3 }}
                  transition={{ type: "spring", stiffness: 320, damping: 26 }}
                >
                  <button
                    type="button"
                    className="sp-project-card__hit"
                    onClick={() => onOpenProject(project.id)}
                    aria-label={`打开 ${project.title}`}
                  />
                  <div className="sp-project-card__top">
                    <span className="sp-project-card__index">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="sp-project-card__status">
                      <i className={`sp-dot ${configured ? "is-on" : "is-off"}`} />
                      {configured ? "可合成" : "待配置"}
                    </span>
                    <div className="sp-project-card__actions">
                      <IconButton
                        icon={Copy}
                        label="复制项目"
                        size="sm"
                        onClick={(event) => {
                          event.stopPropagation();
                          onDuplicateProject(project.id);
                        }}
                      />
                      <IconButton
                        icon={Trash2}
                        label="删除项目"
                        size="sm"
                        onClick={(event) => {
                          event.stopPropagation();
                          onDeleteProject(project.id);
                        }}
                      />
                    </div>
                  </div>

                  <div className="sp-project-card__body">
                    <span className="sp-project-card__unit">{project.unit || project.level}</span>
                    <h2>{project.title}</h2>
                    <p>{project.subtitle}</p>
                  </div>

                  <div className="sp-project-card__wave">
                    <Waveform
                      seed={`${project.id}-${project.lines[0]?.text ?? ""}`}
                      bars={36}
                    />
                    <span>{modeLabel(project)}</span>
                  </div>

                  <div className="sp-project-card__meta">
                    <span>
                      <FileAudio size={12} /> {project.lines.length} 句
                    </span>
                    <span>{formatDuration(estimateProjectMs(project))}</span>
                    <span>{provider?.shortName ?? "EDGE"}</span>
                    <span>
                      <CalendarDays size={12} /> {formatDate(project.updatedAt)}
                    </span>
                  </div>

                  <div className="sp-project-card__footer">
                    <span className="sp-project-card__mode">
                      {project.settings.mode === "dialogue" ? <Users size={12} /> : null}
                      {modeLabel(project)}
                    </span>
                    <span className="sp-project-card__open">
                      打开工程 <ArrowUpRight size={13} />
                    </span>
                  </div>
                </motion.article>
              </StaggerItem>
            );
          })}

          <StaggerItem>
            <button type="button" className="sp-project-card is-new" onClick={onNewProject}>
              <span className="sp-project-card__new-mark">+</span>
              <strong>新建听力项目</strong>
              <p>空白脚本 · 自选供应商</p>
            </button>
          </StaggerItem>
        </Stagger>
      )}
    </div>
  );
}
