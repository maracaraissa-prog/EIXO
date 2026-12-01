import { NavLink } from 'react-router-dom';
import { SECTIONS, sectionNumber } from './sections';
import { Icon } from '../components/ui/Icon';
import styles from './Sidebar.module.css';

interface SidebarProps {
  open: boolean;
  onNavigate: () => void;
}

export function Sidebar({ open, onNavigate }: SidebarProps) {
  return (
    <aside
      id="eixo-sidebar"
      className={`${styles.sidebar} ${open ? styles.open : ''}`}
      aria-label="Navegação principal"
    >
      <div className={styles.brand}>
        <span className={styles.wordmark}>EIXO</span>
        <span className={styles.motto}>a central da minha vida</span>
      </div>

      <nav className={styles.nav}>
        <ol className={styles.list}>
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <NavLink
                to={s.path}
                end={s.path === '/'}
                onClick={onNavigate}
                className={({ isActive }) => `${styles.link} ${isActive ? styles.active : ''}`}
              >
                <span className={styles.num}>{sectionNumber(s.id)}</span>
                <span className={styles.label}>{s.label}</span>
              </NavLink>
            </li>
          ))}
        </ol>
      </nav>

      <div className={styles.footer}>
        <NavLink
          to="/configuracoes"
          onClick={onNavigate}
          className={({ isActive }) => `${styles.footLink} ${isActive ? styles.active : ''}`}
        >
          <Icon name="settings" size={16} />
          <span>Dados &amp; configurações</span>
        </NavLink>
        <p className={styles.localNote}>
          <Icon name="shield" size={14} />
          <span>Seus dados ficam apenas neste dispositivo.</span>
        </p>
      </div>
    </aside>
  );
}
