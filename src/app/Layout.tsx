import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Icon } from '../components/ui/Icon';
import { BackupReminder } from './BackupReminder';
import { ErrorBoundary } from './ErrorBoundary';
import { BottomNav } from './BottomNav';
import styles from './Layout.module.css';

export function Layout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname } = useLocation();

  // Ao trocar de página: fecha o menu (celular) e volta ao topo.
  useEffect(() => {
    setMenuOpen(false);
    window.scrollTo({ top: 0 });
  }, [pathname]);

  // Esc fecha o menu.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  return (
    <div className={styles.shell}>
      <a href="#conteudo" className={styles.skip}>
        Pular para o conteúdo
      </a>

      <header className={styles.topbar}>
        <button
          type="button"
          className={styles.menuButton}
          onClick={() => setMenuOpen(true)}
          aria-label="Abrir menu"
          aria-expanded={menuOpen}
          aria-controls="eixo-sidebar"
        >
          <Icon name="menu" size={22} />
        </button>
        <span className={styles.topWordmark}>EIXO</span>
        <span className={styles.topSpacer} />
      </header>

      <Sidebar open={menuOpen} onNavigate={() => setMenuOpen(false)} />

      {menuOpen && (
        <div className={styles.scrim} onClick={() => setMenuOpen(false)} aria-hidden="true" />
      )}

      <main id="conteudo" className={styles.main}>
        <div className={styles.content}>
          <BackupReminder />
          <ErrorBoundary resetKey={pathname}>
            <Outlet />
          </ErrorBoundary>
        </div>
      </main>

      <BottomNav onMenu={() => setMenuOpen(true)} />
    </div>
  );
}
