'use client';

import { NAV_SECTIONS, type NavSectionId } from '@/lib/navSections';
import { useUIStore } from '@/store/useUIStore';
import { useProjectStore } from '@/store/useProjectStore';
import { Sparkles } from 'lucide-react';
import { AddIcon, BoardIcon, LibraryIcon, MoonIcon, ProjectsIcon, SunIcon, ThreeDIcon, WebIcon } from './EditorIcons';

const ICONS: Record<NavSectionId, React.ReactNode> = {
  studio: <Sparkles size={14} />,
  projects: <ProjectsIcon />,
  library: <LibraryIcon />,
  '3d': <ThreeDIcon />,
  web: <WebIcon />,
  board: <BoardIcon />,
};

const NAV = NAV_SECTIONS.filter((section) => !section.experimental);

export default function IconRail({
  variant = 'rail',
  topbarSection = 'all',
}: {
  variant?: 'rail' | 'topbar';
  topbarSection?: 'nav' | 'theme' | 'all';
}) {
  const active = useUIStore((s) => s.nav);
  const theme = useUIStore((s) => s.theme);
  const setNav = useUIStore((s) => s.setNav);
  const toggleTheme = useUIStore((s) => s.toggleTheme);
  const createProject = useProjectStore((s) => s.create);
  const projectCount = useProjectStore((s) => s.projects.length);

  const newProject = () => {
    createProject(`Project ${projectCount + 1}`);
    setNav('projects');
    try {
      window.history.pushState(null, '', '/projects');
    } catch {
      /* fallback */
    }
  };

  const handleNavClick = (id: NavSectionId, href: string, e: React.MouseEvent) => {
    e.preventDefault();
    setNav(id);
    try {
      window.history.pushState(null, '', href);
    } catch {
      /* fallback */
    }
  };

  if (variant === 'topbar') {
    // Classic ('library') and Studio ('studio') are shown as centered mode tabs in the top bar
    const topbarNav = NAV.filter((n) => n.id !== 'studio' && n.id !== 'library');
    const showNav = topbarSection === 'all' || topbarSection === 'nav';
    const showTheme = topbarSection === 'all' || topbarSection === 'theme';
    return (
      <nav className="topbar-nav-actions" aria-label={showNav ? 'Workspace navigation' : 'Appearance'}>
        {showNav && (
          <>
            {topbarNav.map((n) => (
              <a
                key={n.id}
                href={n.href}
                onClick={(e) => handleNavClick(n.id, n.href, e)}
                aria-current={active === n.id ? 'page' : undefined}
                className={`floating-dock-item ${active === n.id ? 'active' : ''}`}
              >
                {ICONS[n.id]}
                <span>{n.label}</span>
              </a>
            ))}
            <button type="button" className="floating-dock-item" onClick={newProject} title="Create a new project">
              <AddIcon size={13} />
              <span>New</span>
            </button>
          </>
        )}
        {showTheme && (
          <button
            type="button"
            className="floating-dock-item"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'}
            title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
          >
            {theme === 'dark' ? <SunIcon size={13} /> : <MoonIcon size={13} />}
            <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
          </button>
        )}
      </nav>
    );
  }

  return (
    <aside className="card rail">
      <div className="rail-top">
        <button className="rail-item rail-action" onClick={newProject} title="Create a new project">
          <span className="rail-ico">
            <AddIcon />
          </span>
          <span className="rail-label">New</span>
        </button>
        {NAV.map((n) => (
          <a
            key={n.id}
            href={n.href}
            onClick={(e) => handleNavClick(n.id, n.href, e)}
            aria-current={active === n.id ? 'page' : undefined}
            className={`rail-item ${active === n.id ? 'active' : ''}`}
          >
            <span className="rail-ico">{ICONS[n.id]}</span>
            <span className="rail-label">{n.label}</span>
          </a>
        ))}
      </div>
      <div className="rail-bottom">
        <button
          className="rail-item rail-theme"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'}
          title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
        >
          <span className="rail-ico">
            {theme === 'dark' ? (
              <SunIcon />
            ) : (
              <MoonIcon />
            )}
          </span>
          <span className="rail-label">{theme === 'dark' ? 'Light' : 'Dark'}</span>
        </button>
      </div>
    </aside>
  );
}
