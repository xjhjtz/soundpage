import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  appVersion,
  bootstrap,
  cancelRender,
  checkForUpdate,
  createProject,
  deleteProject,
  downloadUpdate,
  duplicateProject,
  isDesktop,
  onRenderProgress,
  openInstaller,
  renderProject,
  revealFile,
  saveProject,
  saveSettings,
  synthesizeLine,
} from "./lib/api";
import type {
  AppSettings,
  AppView,
  BootstrapData,
  Project,
  ProjectCreateInput,
  ProviderInfo,
  RenderProgress,
  SettingsSection,
  SynthesisResult,
  ThemeId,
  UpdateInfo,
} from "./lib/types";
import { formatDuration } from "./lib/utils";
import { applyTheme, transitionTheme } from "./lib/theme";
import { BrandMark } from "./components/BrandMark";
import { Sidebar } from "./components/Sidebar";
import { Workspace } from "./components/Workspace";
import { ProjectLibrary } from "./components/ProjectLibrary";
import { SettingsPage } from "./components/SettingsPage";
import { ConfirmDialog, NewProjectDialog } from "./components/NewProjectDialog";
import { AppContextMenu } from "./components/AppContextMenu";
import { Button, useToast } from "./components/ui";

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  return "操作没有完成，请稍后再试。";
}

function App() {
  const { showToast } = useToast();
  const [projects, setProjects] = useState<Project[]>([]);
  const [settings, setSettings] = useState<AppSettings>({
    providers: [],
    lastProjectId: null,
    theme: "classic",
    formatting: {
      enabled: false,
      aiFallback: true,
      aiProviderId: "deepseek",
      aiModel: "deepseek-chat",
    },
  });
  const [catalog, setCatalog] = useState<ProviderInfo[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [view, setView] = useState<AppView>("workspace");
  const [loading, setLoading] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);
  const [settingsSection, setSettingsSection] = useState<SettingsSection>("providers");
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const [rendering, setRendering] = useState(false);
  const [renderProgress, setRenderProgress] = useState<RenderProgress | null>(null);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "dirty" | "error">("saved");
  const [currentVersion, setCurrentVersion] = useState("0.6.0");
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [downloadingUpdate, setDownloadingUpdate] = useState(false);

  const saveTimer = useRef<number | null>(null);
  const latestProject = useRef<Project | null>(null);
  const renderingRef = useRef(false);
  const editRevision = useRef(0);
  const renderResetTimer = useRef<number | null>(null);
  const updateCheckedOnce = useRef(false);

  const activeProject = useMemo(
    () => projects.find((project) => project.id === activeId) ?? null,
    [projects, activeId],
  );

  useEffect(() => {
    latestProject.current = activeProject;
  }, [activeProject]);

  useEffect(() => {
    renderingRef.current = rendering;
  }, [rendering]);

  const flushSave = useCallback(async (project?: Project | null) => {
    if (saveTimer.current !== null) {
      window.clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    const target = project ?? latestProject.current;
    if (!target) return;
    const revisionAtStart = editRevision.current;
    setSaveState("saving");
    try {
      const saved = await saveProject(target);
      // Keep newer local edits intact; only adopt the server timestamp.
      setProjects((current) =>
        current.map((item) =>
          item.id === saved.id ? { ...item, updatedAt: saved.updatedAt } : item,
        ),
      );
      setSaveState(revisionAtStart === editRevision.current ? "saved" : "dirty");
    } catch (error) {
      setSaveState("error");
      showToast(`保存失败：${errorMessage(error)}`, "error");
    }
  }, [showToast]);

  const scheduleSave = useCallback(
    (project: Project) => {
      latestProject.current = project;
      setSaveState("dirty");
      if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(() => {
        saveTimer.current = null;
        void flushSave(project);
      }, 700);
    },
    [flushSave],
  );

  const applyBootstrap = useCallback((data: BootstrapData, openProject = true) => {
    setProjects(data.projects);
    applyTheme(data.settings.theme ?? "classic");
    setSettings(data.settings);
    setCatalog(data.catalog);
    const last =
      data.settings.lastProjectId && data.projects.some((p) => p.id === data.settings.lastProjectId)
        ? data.settings.lastProjectId
        : data.projects[0]?.id ?? null;
    setActiveId(last);
    setView(openProject && last ? "workspace" : "library");
  }, []);

  const load = useCallback(async () => {
    setBootError(null);
    setLoading(true);
    try {
      const data = await bootstrap();
      applyBootstrap(data);
    } catch (error) {
      setBootError(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }, [applyBootstrap]);

  useEffect(() => {
    void load();
    void appVersion().then(setCurrentVersion);
  }, [load]);

  const checkUpdates = useCallback(async (silent = false) => {
    setCheckingUpdate(true);
    setUpdateError(null);
    try {
      const info = await checkForUpdate();
      setUpdateInfo(info);
      setCurrentVersion(info.currentVersion);
      if (info.hasUpdate && !silent) {
        showToast(`发现新版本 v${info.latestVersion}。`, "success");
      }
    } catch (error) {
      setUpdateError(errorMessage(error));
      if (!silent) showToast(errorMessage(error), "error");
    } finally {
      setCheckingUpdate(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (loading || updateCheckedOnce.current) return;
    updateCheckedOnce.current = true;
    void checkUpdates(true);
  }, [loading, checkUpdates]);

  useEffect(() => {
    let unlisten: (() => void) | null = null;
    void onRenderProgress((progress) => {
      setRenderProgress(progress);
    }).then((dispose) => {
      unlisten = dispose;
    });
    return () => {
      unlisten?.();
    };
  }, []);

  const changeProject = (project: Project) => {
    if (renderingRef.current) {
      showToast("整轨合成中，完成后再修改脚本。");
      return;
    }
    editRevision.current += 1;
    latestProject.current = project;
    setProjects((current) =>
      current.map((item) => (item.id === project.id ? project : item)),
    );
    scheduleSave(project);
  };

  const rememberProject = (id: string) => {
    const next = { ...settings, lastProjectId: id };
    setSettings(next);
    void saveSettings(next).catch(() => undefined);
  };

  const selectProject = async (id: string) => {
    if (id === activeId) {
      setView("workspace");
      return;
    }
    await flushSave();
    setActiveId(id);
    setView("workspace");
    setRenderProgress(null);
    rememberProject(id);
  };

  const openLibrary = async () => {
    await flushSave();
    setView("library");
  };

  const openSettings = async (section?: SettingsSection) => {
    await flushSave();
    if (section) setSettingsSection(section);
    setView("settings");
  };

  const handleDownloadUpdate = async () => {
    if (!updateInfo?.installer) return;
    setDownloadingUpdate(true);
    try {
      const path = await downloadUpdate(
        updateInfo.installer.url,
        updateInfo.installer.name,
      );
      await openInstaller(path);
      showToast("更新安装器已启动，按提示完成安装即可。", "success");
    } catch (error) {
      showToast(`更新下载失败：${errorMessage(error)}`, "error");
    } finally {
      setDownloadingUpdate(false);
    }
  };

  const handleCreate = async (input: ProjectCreateInput) => {
    try {
      const created = await createProject(input);
      setProjects((current) => [created, ...current]);
      setActiveId(created.id);
      setView("workspace");
      setRenderProgress(null);
      setNewProjectOpen(false);
      rememberProject(created.id);
      showToast("项目已创建，开始写第一句吧。", "success");
    } catch (error) {
      showToast(errorMessage(error), "error");
    }
  };

  const handleDuplicate = async (id: string) => {
    try {
      await flushSave();
      const copy = await duplicateProject(id);
      setProjects((current) => [copy, ...current]);
      showToast(`已复制为《${copy.title}》`, "success");
    } catch (error) {
      showToast(errorMessage(error), "error");
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteProject(deleteTarget.id);
      setProjects((current) => current.filter((project) => project.id !== deleteTarget.id));
      if (activeId === deleteTarget.id) {
        const next = projects.find((project) => project.id !== deleteTarget.id)?.id ?? null;
        setActiveId(next);
        setView("library");
        if (next) rememberProject(next);
      }
      showToast("项目已删除。", "success");
    } catch (error) {
      showToast(errorMessage(error), "error");
    } finally {
      setDeleteTarget(null);
    }
  };

  const handleSaveSettings = async (next: AppSettings) => {
    try {
      const saved = await saveSettings(next);
      setSettings(saved);
      showToast("设置已保存。", "success");
    } catch (error) {
      showToast(errorMessage(error), "error");
      throw error;
    }
  };

  const handleThemeChange = (theme: ThemeId, origin?: { x: number; y: number }) => {
    if (theme === settings.theme) return;
    const next: AppSettings = { ...settings, theme };
    transitionTheme(() => {
      flushSync(() => setSettings(next));
      applyTheme(theme);
    }, origin);
    void saveSettings(next)
      .then((saved) => {
        setSettings((current) =>
          current.theme === saved.theme ? { ...current, theme: saved.theme } : current,
        );
      })
      .catch((error) => {
        showToast(`主题未能保存：${errorMessage(error)}`, "error");
      });
  };

  const handleRender = async () => {
    if (!activeProject || renderingRef.current) return;
    if (activeProject.lines.every((line) => !line.text.trim())) {
      showToast("脚本还没有可合成的内容。", "error");
      return;
    }
    const providerConfigured =
      activeProject.settings.providerId === "edge" ||
      Boolean(
        settings.providers.find((provider) => provider.id === activeProject.settings.providerId)
          ?.apiKey.trim(),
      );
    if (!providerConfigured) {
      showToast("先配置当前供应商的 API Key。", "error");
      void openSettings("providers");
      return;
    }
    await flushSave(activeProject);
    if (renderResetTimer.current !== null) {
      window.clearTimeout(renderResetTimer.current);
      renderResetTimer.current = null;
    }
    setRendering(true);
    setRenderProgress({
      stage: "synthesize",
      current: 0,
      total: activeProject.lines.length,
      percent: 0,
      message: "准备合成",
    });
    try {
      const result = await renderProject(activeProject);
      setProjects((current) =>
        current.map((project) =>
          project.id === activeProject.id
            ? {
                ...project,
                renders: [
                  result.record,
                  ...project.renders.filter((render) => render.id !== result.record.id),
                ].slice(0, 12),
              }
            : project,
        ),
      );
      if (isDesktop) {
        const data = await bootstrap();
        applyBootstrap(data);
        setView("workspace");
        setActiveId(activeProject.id);
      }
      setRenderProgress({
        stage: "done",
        current: activeProject.lines.length,
        total: activeProject.lines.length,
        percent: 100,
        message: "整轨已生成",
      });
      showToast(
        `整轨已生成 · ${formatDuration(result.record.durationMs)} · ${
          result.synthesizedLines
        } 句新合成`,
        "success",
      );
      renderResetTimer.current = window.setTimeout(() => {
        setRenderProgress(null);
        renderResetTimer.current = null;
      }, 4200);
    } catch (error) {
      const message = errorMessage(error);
      showToast(message.includes("取消") ? "已停止合成。" : message, "error");
    } finally {
      setRendering(false);
    }
  };

  const handleCancelRender = async () => {
    try {
      await cancelRender();
      showToast("正在停止合成，已生成的句子会保留缓存。");
    } catch (error) {
      showToast(errorMessage(error), "error");
    }
  };

  const handleSynthesizeLine = async (
    project: Project,
    lineId: string,
    force = false,
  ): Promise<SynthesisResult> => {
    const result = await synthesizeLine(project, lineId, force);
    const next: Project = {
      ...project,
      lines: project.lines.map((line) => {
        if (line.id !== lineId) return line;
        const manualIsCurrent = Boolean(
          line.trimManual && line.audio?.hash === result.hash,
        );
        return {
          ...line,
          trimStartMs: manualIsCurrent ? line.trimStartMs ?? 0 : result.trimStartMs,
          trimEndMs: manualIsCurrent ? line.trimEndMs ?? 0 : result.trimEndMs,
          trimManual: manualIsCurrent,
          audio: {
                path: result.path,
                durationMs: result.durationMs,
                rawDurationMs: result.rawDurationMs,
                hash: result.hash,
                providerId: result.providerId,
                voiceId: result.voiceId,
          },
        };
      }),
    };
    changeProject(next);
    return result;
  };

  const handleOpenOutput = async (path: string) => {
    if (!path) {
      showToast("预览模式没有本地输出文件。", "error");
      return;
    }
    try {
      await revealFile(path);
    } catch (error) {
      showToast(errorMessage(error), "error");
    }
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const meta = event.metaKey || event.ctrlKey;
      if (!meta) return;
      if (event.key === "Enter") {
        event.preventDefault();
        void handleRender();
      }
      if (event.key.toLowerCase() === "s") {
        event.preventDefault();
        void flushSave();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  useEffect(() => {
    const onBeforeUnload = () => {
      if (latestProject.current) void saveProject(latestProject.current);
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  if (loading) {
    return (
      <div className="sp-boot">
        <BrandMark size={52} />
        <span className="sp-boot__line" />
        <p>正在打开声页工作台</p>
      </div>
    );
  }

  if (bootError) {
    return (
      <div className="sp-boot is-error">
        <span className="sp-boot__error-icon">
          <AlertTriangle size={22} />
        </span>
        <h1>工作台没有打开</h1>
        <p>{bootError}</p>
        <Button variant="primary" icon={RefreshCw} onClick={() => void load()}>
          重新尝试
        </Button>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <Sidebar
        projects={projects}
        activeId={activeId}
        view={view}
        settings={settings}
        catalog={catalog}
        saveState={saveState}
        updateAvailable={Boolean(updateInfo?.hasUpdate)}
        version={currentVersion}
        onSelectProject={(id) => void selectProject(id)}
        onLibrary={() => void openLibrary()}
        onNewProject={() => setNewProjectOpen(true)}
        onOpenSettings={(section) => void openSettings(section)}
      />

      <main className="sp-main">
        <AnimatePresence mode="wait">
          {view === "settings" ? (
            <motion.div
              key="settings"
              className="sp-main__view"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            >
              <SettingsPage
                settings={settings}
                catalog={catalog}
                section={settingsSection}
                onSectionChange={setSettingsSection}
                onSave={handleSaveSettings}
                onThemeChange={handleThemeChange}
                currentVersion={currentVersion}
                updateInfo={updateInfo}
                checkingUpdate={checkingUpdate}
                updateError={updateError}
                downloadingUpdate={downloadingUpdate}
                onCheckUpdate={() => void checkUpdates(false)}
                onDownloadUpdate={() => void handleDownloadUpdate()}
              />
            </motion.div>
          ) : view === "workspace" && activeProject ? (
            <motion.div
              key={activeProject.id}
              className="sp-main__view"
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            >
              <Workspace
                project={activeProject}
                settings={settings}
                catalog={catalog}
                saveState={saveState}
                renderProgress={renderProgress}
                rendering={rendering}
                onProjectChange={changeProject}
                onBackToLibrary={() => void openLibrary()}
                onOpenGlobalSettings={() => void openSettings("providers")}
                onRender={() => void handleRender()}
                onCancelRender={() => void handleCancelRender()}
                onOpenOutput={handleOpenOutput}
                onSynthesizeLine={handleSynthesizeLine}
              />
            </motion.div>
          ) : (
            <motion.div
              key="library"
              className="sp-main__view"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            >
              <ProjectLibrary
                projects={projects}
                settings={settings}
                catalog={catalog}
                onOpenProject={(id) => void selectProject(id)}
                onNewProject={() => setNewProjectOpen(true)}
                onDuplicateProject={(id) => void handleDuplicate(id)}
                onDeleteProject={(id) =>
                  setDeleteTarget(projects.find((project) => project.id === id) ?? null)
                }
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <NewProjectDialog
        open={newProjectOpen}
        catalog={catalog}
        settings={settings}
        onClose={() => setNewProjectOpen(false)}
        onCreate={handleCreate}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`删除《${deleteTarget?.title ?? ""}》？`}
        description="项目脚本、缓存音频与默认导出目录里的整轨会从本机删除，无法撤销；手动选到其他文件夹的成品不会被删除。"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
      />

      <AppContextMenu />

      <div className="sp-shortcut-hint">
        <kbd>⌘</kbd>
        <kbd>↵</kbd>
        <span>生成整轨</span>
      </div>

      {!isDesktop ? (
        <div className="sp-preview-badge" title="当前是浏览器设计预览，桌面端拥有完整合成能力">
          <span />
          DESIGN PREVIEW
        </div>
      ) : null}
    </div>
  );
}

export default App;
