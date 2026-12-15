import {
  AlertTriangle,
  ArrowUpRight,
  AudioLines,
  Check,
  Code2,
  Download,
  Info,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { useEffect, useState } from "react";
import { githubContributors, openExternalUrl } from "../lib/api";
import type { GithubContributor, UpdateInfo } from "../lib/types";
import { formatBytes } from "../lib/utils";
import { CONTRIBUTORS, CREDITS, RELEASES } from "../lib/releases";
import { BrandMark } from "./BrandMark";
import { Button, useToast } from "./ui";

interface AboutViewProps {
  /** Render inside the settings page without its own scrolling canvas. */
  embedded?: boolean;
  currentVersion: string;
  updateInfo: UpdateInfo | null;
  checkingUpdate: boolean;
  updateError: string | null;
  downloadingUpdate: boolean;
  onCheckUpdate: () => void;
  onDownloadUpdate: () => void;
}

function shortDate(value: string) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("zh-CN", { year: "numeric", month: "short", day: "numeric" });
}

function trimNotes(notes: string) {
  const normalized = notes
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*/g, "")
    .replace(/`/g, "")
    .trim();
  return normalized.length > 420 ? `${normalized.slice(0, 420)}…` : normalized;
}

export function AboutView({
  embedded = false,
  currentVersion,
  updateInfo,
  checkingUpdate,
  updateError,
  downloadingUpdate,
  onCheckUpdate,
  onDownloadUpdate,
}: AboutViewProps) {
  const { showToast } = useToast();
  const currentRelease = RELEASES[0];
  const latestVersion = updateInfo?.latestVersion ?? currentVersion;
  const updateAvailable = Boolean(updateInfo?.hasUpdate);
  const [contributors, setContributors] = useState<GithubContributor[] | null>(null);
  const [contributorsLoading, setContributorsLoading] = useState(true);
  const [contributorsError, setContributorsError] = useState<string | null>(null);

  const loadContributors = async () => {
    setContributorsLoading(true);
    setContributorsError(null);
    try {
      setContributors(await githubContributors());
    } catch (error) {
      setContributorsError(error instanceof Error ? error.message : String(error));
    } finally {
      setContributorsLoading(false);
    }
  };

  useEffect(() => {
    void loadContributors();
  }, []);

  const contributorName = (login: string) =>
    login.toLowerCase() === "xjhjtz" ? "xjhjtzac" : login;

  const openLink = async (url: string) => {
    try {
      await openExternalUrl(url);
    } catch (error) {
      showToast(`无法打开链接：${error instanceof Error ? error.message : String(error)}`, "error");
    }
  };

  return (
    <div className={embedded ? "sp-about is-embedded" : "sp-about"}>
      <header className="sp-about__hero">
        <div className="sp-about__brand">
          <BrandMark size={72} />
          <div>
            <span className="sp-eyebrow">ABOUT · 关于声页</span>
            <h1>声页</h1>
            <p>SOUNDPAGE · LISTENING MATERIAL STUDIO</p>
          </div>
        </div>
        <div className="sp-about__version-block">
          <span className="sp-about__version">v{currentVersion}</span>
          <span>Windows x64 · 本地优先</span>
        </div>
      </header>

      <p className="sp-about__lede">
        把英语听力脚本、男女声与旁白、句间停顿、片头音乐和整轨导出收进一个安静的桌面工作台。
        不依赖云端工程，不替你改写教材，所有项目、密钥与音频都留在本机。
      </p>

      <div className="sp-about__grid">
        <section className="sp-about__card sp-about__update">
          <div className="sp-about__card-head">
            <div>
              <span className="sp-about__kicker">OTA UPDATE</span>
              <h2>在线更新</h2>
            </div>
            <span className="sp-about__source">
              <Code2 size={12} /> GitHub Releases
            </span>
          </div>

          {checkingUpdate ? (
            <div className="sp-about__update-state">
              <LoaderCircle size={18} className="sp-spin" />
              <div>
                <strong>正在读取最新 Release…</strong>
                <span>只检查版本与安装包，不会上传本机数据。</span>
              </div>
            </div>
          ) : updateError ? (
            <div className="sp-about__update-state is-error">
              <AlertTriangle size={18} />
              <div>
                <strong>检查更新失败</strong>
                <span>{updateError}</span>
              </div>
            </div>
          ) : updateAvailable ? (
            <div className="sp-about__update-available">
              <div className="sp-about__update-version">
                <span>新版本可用</span>
                <strong>
                  v{currentVersion} <i>→</i> v{latestVersion}
                </strong>
              </div>
              {updateInfo?.installer ? (
                <span className="sp-about__update-size">
                  {updateInfo.installer.name} · {formatBytes(updateInfo.installer.size)}
                </span>
              ) : null}
              {updateInfo?.notes ? (
                <pre className="sp-about__update-notes">{trimNotes(updateInfo.notes)}</pre>
              ) : null}
              <div className="sp-about__update-actions">
                <Button
                  variant="primary"
                  icon={Download}
                  loading={downloadingUpdate}
                  onClick={onDownloadUpdate}
                  disabled={!updateInfo?.installer}
                >
                  下载并运行安装器
                </Button>
                <Button
                  variant="ghost"
                  icon={ArrowUpRight}
                  onClick={() => void openLink(updateInfo?.releaseUrl ?? "https://github.com/xjhjtz/soundpage/releases")}
                >
                  Release 页面
                </Button>
              </div>
              <p className="sp-about__update-note">
                安装器启动后按提示完成更新。项目、缓存与密钥都在独立数据目录，不会被覆盖。
              </p>
            </div>
          ) : (
            <div className="sp-about__update-state is-current">
              <span className="sp-about__current-icon">
                <Check size={17} />
              </span>
              <div>
                <strong>已是最新版本</strong>
                <span>
                  当前 v{currentVersion}
                  {updateInfo?.publishedAt ? ` · 上次发布 ${shortDate(updateInfo.publishedAt)}` : ""}
                </span>
              </div>
              <Button
                variant="ghost"
                size="sm"
                icon={RefreshCw}
                onClick={onCheckUpdate}
              >
                重新检查
              </Button>
            </div>
          )}

          {!checkingUpdate && !updateAvailable && !updateError ? (
            <div className="sp-about__update-meta">
              <span>
                <ShieldCheck size={12} /> 安装包来自本仓库的 HTTPS Release
              </span>
              <button type="button" onClick={onCheckUpdate}>
                <RefreshCw size={12} /> 检查更新
              </button>
            </div>
          ) : null}
        </section>

        <section className="sp-about__card sp-about__features">
          <div className="sp-about__card-head">
            <div>
              <span className="sp-about__kicker">FOUNDATION</span>
              <h2>这套工具</h2>
            </div>
            <AudioLines size={15} className="sp-about__muted-icon" />
          </div>
          <dl className="sp-about__facts">
            <div>
              <dt>桌面壳</dt>
              <dd>Tauri 2.13</dd>
            </div>
            <div>
              <dt>界面</dt>
              <dd>React 19 + TypeScript</dd>
            </div>
            <div>
              <dt>音频</dt>
              <dd>Rust · WAV / FLAC / MP3</dd>
            </div>
            <div>
              <dt>动效</dt>
              <dd>Motion 弹簧与 View Transition</dd>
            </div>
          </dl>
          <div className="sp-about__links">
            <button type="button" onClick={() => void openLink("https://github.com/xjhjtz/soundpage")}>
              <Code2 size={13} /> 源码
            </button>
            <button
              type="button"
              onClick={() => void openLink("https://github.com/xjhjtz/soundpage/issues")}
            >
              <Info size={13} /> 反馈
            </button>
            <button
              type="button"
              onClick={() => void openLink("https://github.com/xjhjtz/soundpage/blob/main/LICENSE")}
            >
              MIT License
            </button>
          </div>
        </section>

        <section className="sp-about__card sp-about__release">
          <div className="sp-about__card-head">
            <div>
              <span className="sp-about__kicker">CURRENT RELEASE</span>
              <h2>这一版更新了什么</h2>
            </div>
            <span className="sp-about__release-version">v{currentRelease.version}</span>
          </div>
          <p className="sp-about__release-title">{currentRelease.title}</p>
          <ul className="sp-about__highlights">
            {currentRelease.highlights.map((highlight) => (
              <li key={highlight}>
                <span />
                {highlight}
              </li>
            ))}
          </ul>
          <div className="sp-about__previous">
            <span>更早版本</span>
            {RELEASES.slice(1).map((release) => (
              <button
                type="button"
                key={release.version}
                onClick={() => void openLink("https://github.com/xjhjtz/soundpage/releases")}
              >
                v{release.version}
              </button>
            ))}
          </div>
        </section>

        <section className="sp-about__card sp-about__credits">
          <div className="sp-about__card-head">
            <div>
              <span className="sp-about__kicker">GITHUB CONTRIBUTORS</span>
              <h2>贡献墙</h2>
            </div>
            <button
              type="button"
              className="sp-about__github-link"
              onClick={() => void openLink("https://github.com/xjhjtz/soundpage/graphs/contributors")}
            >
              <Code2 size={12} /> 在 GitHub 查看
            </button>
          </div>

          {contributorsLoading ? (
            <div className="sp-about__contributors-state">
              <LoaderCircle size={14} className="sp-spin" /> 从 GitHub 读取贡献者…
            </div>
          ) : contributorsError ? (
            <div className="sp-about__contributors-state is-error">
              <AlertTriangle size={14} />
              <span>{contributorsError}</span>
              <button type="button" onClick={() => void loadContributors()}>
                重试
              </button>
            </div>
          ) : (
            <div className="sp-about__contributor-wall">
              {(contributors ?? []).map((person) => (
                <button
                  type="button"
                  key={person.login}
                  className="sp-about__contributor"
                  onClick={() => void openLink(person.htmlUrl)}
                  title={`${contributorName(person.login)} · ${person.contributions} commits`}
                >
                  <img
                    src={person.avatarUrl}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                  />
                  <span>
                    <strong>{contributorName(person.login)}</strong>
                    <em>@{person.login} · {person.contributions} commits</em>
                  </span>
                  <ArrowUpRight size={12} />
                </button>
              ))}
              {!contributors?.length ? (
                <span className="sp-about__contributors-state">还没有贡献记录。</span>
              ) : null}
            </div>
          )}

          {contributorsError ? (
            <div className="sp-about__fallback-people">
              {CONTRIBUTORS.map((person) => (
                <span key={person.name}>
                  <span className="sp-about__avatar">{person.initials}</span>
                  <strong>{person.name}</strong>
                  <em>{person.role}</em>
                </span>
              ))}
            </div>
          ) : null}

          <div className="sp-about__credits-extra">
            <span className="sp-about__credits-label">特别致谢</span>
            {CREDITS.map((person) => (
              <button
                type="button"
                key={person.name}
                onClick={() => void openLink(person.url)}
              >
                {person.name} · {person.role}
              </button>
            ))}
          </div>
          <p className="sp-about__thanks">
            也感谢每一个把课堂听力做得更好的老师、编辑和学生。
          </p>
        </section>
      </div>

      <footer className="sp-about__footer">
        <span>声页 SoundPage · 本地优先 · MIT</span>
        <span>BUILT WITH TAURI / RUST / REACT</span>
      </footer>
    </div>
  );
}
