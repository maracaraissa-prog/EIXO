import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Icon, Modal, type IconName } from '../components/ui';
import styles from './BottomNav.module.css';

const QUICK: { label: string; hint: string; icon: IconName; to: string }[] = [
  { label: 'Despesa', hint: 'Finanças', icon: 'plus', to: '/financas?novo=despesa' },
  { label: 'Receita', hint: 'Finanças', icon: 'plus', to: '/financas?novo=receita' },
  { label: 'Refeição', hint: 'Saúde', icon: 'plus', to: '/saude?novo=refeicao' },
  { label: 'Treino', hint: 'Saúde', icon: 'check', to: '/saude?aba=treinos&novo=treino' },
  { label: 'Diário', hint: 'Escrever', icon: 'edit', to: '/diario' },
  { label: 'Evento', hint: 'Agenda', icon: 'plus', to: '/agenda?novo=evento' },
  { label: 'Estudar', hint: 'Cronômetro', icon: 'chevronRight', to: '/estudos?aba=sessoes' },
  { label: 'Gratidão', hint: 'Espiritualidade', icon: 'edit', to: '/espiritualidade?aba=gratidao' },
];

/** Barra inferior do celular: atalhos principais e registro rápido com um toque. */
export function BottomNav({ onMenu }: { onMenu: () => void }) {
  const [quickOpen, setQuickOpen] = useState(false);
  const navigate = useNavigate();

  const tab = (to: string, label: string, icon: IconName, end = false) => (
    <NavLink to={to} end={end} className={({ isActive }) => `${styles.tab} ${isActive ? styles.active : ''}`}>
      <Icon name={icon} size={20} />
      <span>{label}</span>
    </NavLink>
  );

  return (
    <>
      <nav className={styles.bar} aria-label="Navegação rápida">
        {tab('/', 'Início', 'home', true)}
        {tab('/agenda', 'Agenda', 'calendar')}
        <button type="button" className={styles.add} onClick={() => setQuickOpen(true)} aria-label="Registrar algo">
          <Icon name="plus" size={24} strokeWidth={2} />
        </button>
        {tab('/financas', 'Finanças', 'wallet')}
        <button type="button" className={styles.tab} onClick={onMenu}>
          <Icon name="menu" size={20} />
          <span>Menu</span>
        </button>
      </nav>

      <Modal open={quickOpen} onClose={() => setQuickOpen(false)} eyebrow="Registro rápido" title="O que você quer registrar?" size="sm">
        <div className={styles.grid}>
          {QUICK.map((q) => (
            <button
              key={q.to}
              type="button"
              className={styles.quick}
              onClick={() => {
                setQuickOpen(false);
                navigate(q.to);
              }}
            >
              <Icon name={q.icon} size={18} />
              <span className={styles.quickLabel}>{q.label}</span>
              <span className={styles.quickHint}>{q.hint}</span>
            </button>
          ))}
        </div>
      </Modal>
    </>
  );
}
