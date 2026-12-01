import { useState } from 'react';
import {
  Button,
  Card,
  Divider,
  EmptyState,
  FieldRow,
  Grid,
  IconButton,
  Modal,
  PageHeader,
  ProgressRing,
  Segmented,
  SelectField,
  Tabs,
  Tag,
  TextArea,
  TextField,
  useConfirm,
  useToast,
} from '../../components/ui';
import styles from './StyleGuidePage.module.css';

const SWATCHES = [
  ['--paper', 'Off-white'],
  ['--ivory', 'Marfim'],
  ['--linen', 'Linho'],
  ['--sand', 'Areia'],
  ['--champagne', 'Champagne'],
  ['--rose-mist', 'Névoa rosé'],
  ['--rose', 'Rosa antigo'],
  ['--rose-deep', 'Rosé queimado'],
  ['--coffee', 'Café'],
  ['--ink', 'Grafite'],
] as const;

/**
 * Guia de estilo: mostra a identidade visual e os componentes base
 * funcionando. Serve para validar a estética antes dos módulos.
 */
export function StyleGuidePage() {
  const [tab, setTab] = useState<'a' | 'b' | 'c'>('a');
  const [view, setView] = useState<'dia' | 'semana' | 'mes'>('semana');
  const [modal, setModal] = useState(false);
  const [ringValue, setRingValue] = useState(1250);
  const confirm = useConfirm();
  const toast = useToast();

  const askDelete = async () => {
    const ok = await confirm({
      title: 'Excluir este registro?',
      message: 'Esta ação não pode ser desfeita.',
      confirmLabel: 'Excluir',
      danger: true,
    });
    toast(ok ? 'Exemplo: registro excluído' : 'Exclusão cancelada', ok ? 'ok' : 'default');
  };

  const goal = 1800;
  const remaining = goal - ringValue;

  return (
    <>
      <PageHeader
        eyebrow="Identidade"
        title="Guia de estilo"
        subtitle="Cores, tipografia e componentes do EIXO."
      />

      <Card title="Paleta" eyebrow="Cores">
        <div className={styles.swatches}>
          {SWATCHES.map(([v, name]) => (
            <div key={v} className={styles.swatch}>
              <span className={styles.chip} style={{ background: `var(${v})` }} />
              <span className={styles.swName}>{name}</span>
            </div>
          ))}
        </div>
      </Card>

      <Divider label="Tipografia" />

      <div className={styles.type}>
        <p className={styles.display}>Uma vida bem escrita</p>
        <h2 className={styles.h2}>Títulos em serifa clássica</h2>
        <p className={styles.italic}>e itálicos para os momentos de pausa.</p>
        <p className={styles.body}>
          Textos e informações em uma sans-serif moderna e legível, com números tabulares para valores:{' '}
          <span className="numeric">R$ 1.234,56 · 1.850 kcal · 72,4 kg</span>.
        </p>
      </div>

      <Divider label="Componentes" />

      <Grid min={320}>
        <Card title="Botões" eyebrow="Ações">
          <div className={styles.row}>
            <Button variant="primary" icon="plus">
              Novo registro
            </Button>
            <Button>Secundário</Button>
            <Button variant="quiet">Discreto</Button>
          </div>
          <div className={styles.row}>
            <Button variant="danger" icon="trash" size="sm" onClick={askDelete}>
              Testar confirmação
            </Button>
            <Button size="sm" onClick={() => toast('Registro salvo', 'ok')}>
              Testar aviso
            </Button>
            <IconButton icon="edit" label="Editar" />
            <IconButton icon="trash" label="Excluir" />
          </div>
        </Card>

        <Card title="Etiquetas e abas" eyebrow="Organização">
          <div className={styles.row}>
            <Tag>Neutra</Tag>
            <Tag tone="rose">Rosé</Tag>
            <Tag tone="ok">Pago</Tag>
            <Tag tone="warn">Vence hoje</Tag>
            <Tag tone="danger">Atrasado</Tag>
          </div>
          <Tabs
            label="Exemplo de abas"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'a', label: 'Resumo' },
              { value: 'b', label: 'Lançamentos' },
              { value: 'c', label: 'Planejamento' },
            ]}
          />
          <Segmented
            label="Exemplo de visão"
            value={view}
            onChange={setView}
            options={[
              { value: 'dia', label: 'Dia' },
              { value: 'semana', label: 'Semana' },
              { value: 'mes', label: 'Mês' },
            ]}
          />
        </Card>

        <Card title="Anel de progresso" eyebrow="Indicadores">
          <div className={styles.ringWrap}>
            <ProgressRing value={ringValue} max={goal} label={`${ringValue} de ${goal} kcal`}>
              <span className={styles.ringNum}>{Math.abs(remaining).toLocaleString('pt-BR')}</span>
              <span className={styles.ringLabel}>{remaining >= 0 ? 'restantes' : 'acima da meta'}</span>
            </ProgressRing>
            <TextField
              label="Simular consumo (kcal)"
              type="number"
              inputMode="numeric"
              value={ringValue}
              onChange={(e) => setRingValue(Number(e.target.value) || 0)}
              hint={`Meta de exemplo: ${goal} kcal`}
            />
          </div>
        </Card>

        <Card title="Formulário" eyebrow="Campos">
          <div className={styles.form}>
            <TextField label="Título" placeholder="Ex.: Consulta médica" />
            <FieldRow>
              <TextField label="Data" type="date" />
              <SelectField label="Categoria" defaultValue="">
                <option value="" disabled>
                  Escolha…
                </option>
                <option>Pessoal</option>
                <option>Saúde</option>
              </SelectField>
            </FieldRow>
            <Button variant="primary" onClick={() => setModal(true)}>
              Abrir janela
            </Button>
          </div>
        </Card>
      </Grid>

      <Divider />

      <Card tone="flat">
        <EmptyState
          title="Nada registrado ainda"
          text="Assim aparece uma área vazia — pronta para receber seus primeiros registros."
          action={<Button icon="plus">Adicionar</Button>}
        />
      </Card>

      <Modal
        open={modal}
        onClose={() => setModal(false)}
        eyebrow="Exemplo"
        title="Registro rápido"
        footer={
          <>
            <Button variant="quiet" onClick={() => setModal(false)}>
              Cancelar
            </Button>
            <Button variant="primary" onClick={() => setModal(false)}>
              Salvar
            </Button>
          </>
        }
      >
        <TextField label="Título" autoFocus />
        <TextArea label="Observações" />
      </Modal>
    </>
  );
}
