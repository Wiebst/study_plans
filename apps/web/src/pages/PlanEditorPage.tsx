import {
  App as AntApp,
  Badge,
  Button,
  Card,
  Drawer,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Spin,
  Table,
  Tag,
  Timeline,
  Tooltip,
  Typography,
} from 'antd';
import {
  ArrowLeftOutlined,
  DeleteOutlined,
  DownloadOutlined,
  HistoryOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate, useParams } from 'react-router-dom';
import { RootState } from '../app/store';
import {
  Element,
  useCreateElementMutation,
  useDeleteElementMutation,
  useGetHistoryQuery,
  useGetPlanQuery,
  useSaveAttestationMutation,
  useSaveHoursMutation,
  useUpdateElementMutation,
} from '../app/api';

const FORM_OPTIONS = [
  { value: 'EXAM', label: 'Э' },
  { value: 'DIFF_CREDIT', label: 'ДЗ' },
  { value: 'COMPLEX_DIFF_CREDIT', label: 'КДЗ' },
  { value: 'COMPLEX_EXAM', label: 'КЭ' },
  { value: 'MODULE_EXAM', label: 'ЭМ' },
  { value: 'CREDIT', label: 'З' },
  { value: 'CREDIT_GRADED', label: 'ЗМ' },
  { value: 'DEFENSE', label: 'Защита' },
];
const LABEL: Record<string, string> = Object.fromEntries(FORM_OPTIONS.map((o) => [o.value, o.label]));

const FULL_LABEL: Record<string, string> = {
  EXAM: 'Экзамен',
  DIFF_CREDIT: 'Дифференцированный зачёт',
  COMPLEX_DIFF_CREDIT: 'Комплексный диф. зачёт',
  COMPLEX_EXAM: 'Комплексный экзамен',
  MODULE_EXAM: 'Экзамен по модулю',
  CREDIT: 'Зачёт',
  CREDIT_GRADED: 'Зачёт с оценкой',
  DEFENSE: 'Защита',
  OTHER: 'Другое',
};

const FORM_OPTIONS_FULL = FORM_OPTIONS.map((o) => ({ value: o.value, label: FULL_LABEL[o.value] }));

function flattenRows(list: Element[]): any[] {
  const byParent = new Map<number | null, Element[]>();
  for (const el of list) {
    const key = el.parentId ?? null;
    if (!byParent.has(key)) byParent.set(key, []);
    byParent.get(key)!.push(el);
  }
  for (const arr of byParent.values()) arr.sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);

  const out: any[] = [];
  const walk = (parentId: number | null, depth: number) => {
    for (const el of byParent.get(parentId) || []) {
      out.push({ ...el, depth });
      walk(el.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

export default function PlanEditorPage() {
  const { id } = useParams();
  const planId = Number(id);
  const navigate = useNavigate();
  const { message } = AntApp.useApp();
  const role = useSelector((s: RootState) => s.auth.user?.role);
  const canEdit = role !== 'VIEWER';
  const token = useSelector((s: RootState) => s.auth.token);

  const { data, isLoading } = useGetPlanQuery(planId);
  const [elements, setElements] = useState<Element[]>([]);
  const [status, setStatus] = useState<'saved' | 'pending' | 'saving' | 'error'>('saved');

  const [saveHours] = useSaveHoursMutation();
  const [saveAttestation] = useSaveAttestationMutation();
  const [updateElement] = useUpdateElementMutation();
  const [deleteElement] = useDeleteElementMutation();
  const [createElement] = useCreateElementMutation();

  const [historyOpen, setHistoryOpen] = useState(false);
  const { data: history = [] } = useGetHistoryQuery(planId, { skip: !historyOpen });

  const [modalOpen, setModalOpen] = useState(false);
  const [attElement, setAttElement] = useState<Element | null>(null);
  const [attOpen, setAttOpen] = useState(false);
  const [attSemester, setAttSemester] = useState(1);
  const [attKind, setAttKind] = useState('EXAM');
  const [form] = Form.useForm();

  const timers = useRef<Record<string, any>>({});

  useEffect(() => {
    if (data) setElements(data.elements);
  }, [data]);

  const rows = useMemo(() => flattenRows(elements), [elements]);

  const childrenByParent = useMemo(() => {
    const map = new Map<number, Element[]>();
    for (const e of elements) {
      if (e.parentId == null) continue;
      if (!map.has(e.parentId)) map.set(e.parentId, []);
      map.get(e.parentId)!.push(e);
    }
    for (const list of map.values()) list.sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
    return map;
  }, [elements]);

  // разделы/циклы/модули: шифр оканчивается на .00 или есть дочерние элементы
  const sectionIds = useMemo(
    () =>
      new Set(
        elements
          .filter((e) => e.code.trim().endsWith('.00') || childrenByParent.has(e.id))
          .map((e) => e.id),
      ),
    [elements, childrenByParent],
  );

  const isSection = (r: any) => sectionIds.has(r.id);

  // часы и общая нагрузка контейнеров считаются автоматически из вложенных предметов
  const computedTotals = useMemo(() => {
    const map = new Map<number, { hours: number[]; total: number }>();
    const calc = (el: Element): { hours: number[]; total: number } => {
      const kids = childrenByParent.get(el.id) || [];
      if (kids.length === 0) {
        const hours = new Array(8).fill(0);
        for (const h of el.hours) if (h.semester >= 1 && h.semester <= 8) hours[h.semester - 1] = h.hours;
        return { hours, total: el.totalHours };
      }
      const hours = new Array(8).fill(0);
      let total = 0;
      for (const kid of kids) {
        const res = calc(kid);
        for (let i = 0; i < 8; i++) hours[i] += res.hours[i];
        total += res.total;
      }
      map.set(el.id, { hours, total });
      return { hours, total };
    };
    for (const el of elements) if (el.parentId == null) calc(el);
    return map;
  }, [elements, childrenByParent]);

  const totalMismatch = useMemo(() => {
    const bad = elements.filter((e) => {
      if (childrenByParent.has(e.id)) return false; // у разделов суммы считаются автоматически
      const sum = e.hours.reduce((a, h) => a + h.hours, 0);
      return sum !== e.totalHours && sum > 0;
    });
    return bad.length;
  }, [elements, childrenByParent]);

  const queue = (key: string, fn: () => Promise<unknown>) => {
    setStatus('pending');
    clearTimeout(timers.current[key]);
    timers.current[key] = setTimeout(async () => {
      setStatus('saving');
      try {
        await fn();
        setStatus('saved');
      } catch (e: any) {
        setStatus('error');
        message.error(e?.data?.message || 'Не удалось сохранить изменение');
      }
    }, 700);
  };

  const patch = (elId: number, p: Partial<Element>) =>
    setElements((prev) => prev.map((e) => (e.id === elId ? { ...e, ...p } : e)));

  const saveField = async (elId: number, p: Record<string, unknown>) => {
    setStatus('saving');
    try {
      await updateElement({ id: elId, patch: p }).unwrap();
      setStatus('saved');
    } catch (e: any) {
      setStatus('error');
      const detail = Array.isArray(e?.data?.message) ? e.data.message[0] : e?.data?.message;
      message.error(detail || 'Не удалось сохранить');
    }
  };

  const setHour = (el: Element, semester: number, value: number) => {
    const hours = el.hours.filter((h) => h.semester !== semester);
    if (value > 0) hours.push({ semester, hours: value });
    hours.sort((a, b) => a.semester - b.semester);
    patch(el.id, { hours });
    queue(`h${el.id}-${semester}`, () => saveHours({ id: el.id, hours: [{ semester, hours: value }] }).unwrap());
  };

  const openAttestation = (el: Element) => {
    const current = [...el.attestations].sort((a, b) => a.semester - b.semester)[0];
    setAttElement(el);
    setAttSemester(current?.semester ?? 1);
    setAttKind(current?.kind ?? 'EXAM');
    setAttOpen(true);
  };

  const applyAttestation = async (forms: { semester: number; kind: string; raw?: string }[]) => {
    if (!attElement) return;
    const sorted = [...forms].sort((a, b) => a.semester - b.semester);
    patch(attElement.id, { attestations: sorted as any });
    setAttElement({ ...attElement, attestations: sorted as any });
    setStatus('saving');
    try {
      await saveAttestation({ id: attElement.id, forms: sorted }).unwrap();
      setStatus('saved');
      setAttOpen(false);
      message.success(sorted.length ? 'Форма аттестации сохранена' : 'Форма аттестации удалена');
    } catch {
      setStatus('error');
      message.error('Не удалось сохранить форму аттестации');
    }
  };

  const saveAtt = () => applyAttestation([{ semester: attSemester, kind: attKind, raw: LABEL[attKind] }]);

  const clearAtt = () => applyAttestation([]);


  const openCreate = (parent?: Element) => {
    form.resetFields();
    form.setFieldsValue({ parentId: parent?.id ?? null, totalHours: 0 });
    setModalOpen(true);
  };


  const submitModal = async () => {
    const values = await form.validateFields();
    try {
      await createElement({ planId, data: values }).unwrap();
      message.success('Элемент добавлен');
      const refreshed = await fetch(`/api/plans/${planId}`, {
        headers: { authorization: `Bearer ${token}` },
      }).then((r) => r.json());
      setElements(refreshed.elements);
      setModalOpen(false);
    } catch (e: any) {
      const detail = Array.isArray(e?.data?.message) ? e.data.message[0] : e?.data?.message;
      message.error(detail || 'Не удалось сохранить элемент');
    }
  };

  const removeElement = async (el: Element) => {
    await deleteElement(el.id).unwrap();
    message.success('Элемент удалён');
    setElements((prev) => prev.filter((e) => e.id !== el.id && e.parentId !== el.id));
  };

  const download = async () => {
    const res = await fetch(`/api/plans/${planId}/export`, {
      headers: { authorization: `Bearer ${token}` },
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Учебный план ${data?.specialty ?? planId}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (isLoading || !data) {
    return (
      <div style={{ padding: 80, textAlign: 'center' }}>
        <Spin size="large" />
      </div>
    );
  }

  const parentOptions = [
    { value: null as any, label: '— корневой уровень —' },
    ...elements.map((e) => ({ value: e.id, label: `${e.code} — ${e.name}` })),
  ];

  const statusBadge: Record<string, { status: any; text: string }> = {
    saved: { status: 'success', text: 'Все изменения сохранены' },
    pending: { status: 'processing', text: 'Есть несохранённые изменения…' },
    saving: { status: 'processing', text: 'Сохранение…' },
    error: { status: 'error', text: 'Ошибка сохранения' },
  };

  return (
    <Card
      title={
        <div className="plan-header">
          <Space size={10}>
            <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/plans')} />
            <div>
              <div style={{ fontWeight: 600 }}>{data.specialty}</div>
              <Space size={6} style={{ marginTop: 2 }}>
                <Tag>{data.academicYear}</Tag>
                <Tag color="blue">{elements.length} элементов</Tag>
                {totalMismatch > 0 && (
                  <Tooltip title="Сумма часов по семестрам не совпадает с общей нагрузкой">
                    <Tag color="orange">{totalMismatch} расхождений</Tag>
                  </Tooltip>
                )}
              </Space>
            </div>
          </Space>
          <Space>
            <span className="save-indicator">
              <Badge status={statusBadge[status].status} /> {statusBadge[status].text}
            </span>
            <Button icon={<HistoryOutlined />} onClick={() => setHistoryOpen(true)}>
              Журнал
            </Button>
            <Button icon={<DownloadOutlined />} onClick={download}>
              Выгрузить
            </Button>
            {canEdit && (
              <Button type="primary" icon={<PlusOutlined />} onClick={() => openCreate()}>
                Добавить
              </Button>
            )}
          </Space>
        </div>
      }
      styles={{ body: { padding: 12 } }}
    >
      <Table
        className="dense-table"
        rowKey="id"
        dataSource={rows}
        rowClassName={(r: any) => (isSection(r) ? (r.depth === 0 ? 'cycle-row' : 'section-row') : '')}
        pagination={false}
        size="small"
        bordered
        scroll={{ x: 1366 }}
        columns={[
          {
            title: 'Код',
            dataIndex: 'code',
            width: 130,
            fixed: 'left',
            onHeaderCell: () => ({ style: { textAlign: 'center' } }),
            render: (v, r: any) => (
              <div style={{ paddingLeft: r.depth * 14 }}>
                {canEdit ? (
                <Input
                  size="small"
                  defaultValue={v}
                  key={`${r.id}-${v}`}
                  onBlur={(e) => {
                    if (e.target.value !== v) {
                      patch(r.id, { code: e.target.value });
                      saveField(r.id, { code: e.target.value });
                    }
                  }}
                />
                ) : (
                  <span style={{ fontWeight: r.depth === 0 ? 700 : 400 }}>{v}</span>
                )}
              </div>
            ),
          },
          {
            title: 'Наименование',
            dataIndex: 'name',
            width: 320,
            fixed: 'left',
            onHeaderCell: () => ({ style: { textAlign: 'center' } }),
            render: (v, r: any) =>
              canEdit ? (
                <Input
                  size="small"
                  defaultValue={v}
                  key={`${r.id}-${v}`}
                  onBlur={(e) => {
                    if (e.target.value !== v) {
                      patch(r.id, { name: e.target.value });
                      saveField(r.id, { name: e.target.value });
                    }
                  }}
                />
              ) : (
                v
              ),
          },
          {
            title: 'Семестр',
            onHeaderCell: () => ({ style: { textAlign: 'center' } }),
            children: Array.from({ length: 8 }, (_, i) => {
              const sem = i + 1;
              return {
                title: String(sem),
                width: 64,
                align: 'center' as const,
                render: (_: any, r: any) => {
                  const computed = computedTotals.get(r.id);
                  if (computed) {
                    const value = computed.hours[sem - 1];
                    return (
                      <span style={{ fontWeight: 600 }} title="Сумма часов вложенных предметов">
                        {value || ''}
                      </span>
                    );
                  }
                  const h = r.hours.find((x: any) => x.semester === sem)?.hours ?? 0;
                  return canEdit ? (
                    <InputNumber
                      size="small"
                      min={0}
                      max={2000}
                      value={h}
                      style={{ width: 56 }}
                      onChange={(v) => setHour(r, sem, Number(v) || 0)}
                    />
                  ) : (
                    h || ''
                  );
                },
              };
            }),
          },
          {
            title: 'Всего',
            width: 80,
            align: 'center' as const,
            render: (_: any, r: any) => {
              const computed = computedTotals.get(r.id);
              if (computed) {
                return (
                  <span style={{ fontWeight: 600 }} title="Сумма общей нагрузки вложенных предметов">
                    {computed.total}
                  </span>
                );
              }
              const sum = r.hours.reduce((a: number, h: any) => a + h.hours, 0);
              const bad = sum !== r.totalHours && sum > 0;
              return canEdit ? (
                <InputNumber
                  size="small"
                  min={0}
                  value={r.totalHours}
                  style={{ width: 72, borderColor: bad ? '#fa8c16' : undefined }}
                  onChange={(v) => {
                    const val = Number(v) || 0;
                    patch(r.id, { totalHours: val });
                    queue(`t${r.id}`, () => updateElement({ id: r.id, patch: { totalHours: val } }).unwrap());
                  }}
                />
              ) : (
                <span style={{ color: bad ? '#fa8c16' : undefined, fontWeight: bad ? 600 : 400 }}>
                  {r.totalHours}
                </span>
              );
            },
          },
          {
            title: 'Аттестация',
            onHeaderCell: () => ({ style: { textAlign: 'center' } }),
            children: [
              {
                title: 'Сем.',
                width: 64,
                align: 'center' as const,
                render: (_: any, r: any) => {
                  if (isSection(r)) {
                    return (
                      <Tooltip title="Раздел: аттестация назначается только предметам">
                        <span style={{ color: '#c0c4cc' }}>—</span>
                      </Tooltip>
                    );
                  }
                  const current = [...r.attestations].sort((a: any, b: any) => a.semester - b.semester)[0];
                  if (!canEdit) return current ? current.semester : '';
                  return (
                    <div style={{ cursor: 'pointer', minHeight: 22 }} onClick={() => openAttestation(r)}>
                      {current ? current.semester : <span style={{ color: '#bfbfbf' }}>—</span>}
                    </div>
                  );
                },
              },
              {
                title: 'Форма',
                width: 90,
                align: 'center' as const,
                render: (_: any, r: any) => {
                  if (isSection(r)) return <span style={{ color: '#c0c4cc' }}>—</span>;
                  const current = [...r.attestations].sort((a: any, b: any) => a.semester - b.semester)[0];
                  if (!canEdit) return current ? LABEL[current.kind] || current.raw || current.kind : '';
                  return (
                    <div style={{ cursor: 'pointer', minHeight: 22 }} onClick={() => openAttestation(r)}>
                      {current ? (
                        <Tooltip title={FULL_LABEL[current.kind] || current.raw}>
                          <Tag color="purple" style={{ marginInlineEnd: 0 }}>
                            {LABEL[current.kind] || current.raw || current.kind}
                          </Tag>
                        </Tooltip>
                      ) : (
                        <span style={{ color: '#bfbfbf' }}>назначить</span>
                      )}
                    </div>
                  );
                },
              },
            ],
          },
          ...(canEdit
            ? [
                {
                  title: '',
                  width: 96,
                  fixed: 'right' as const,
                  render: (_: any, r: any) => (
                    <Space size={2}>
                      <Popconfirm
                        title="Удалить элемент?"
                        description="Дочерние элементы также будут удалены."
                        okText="Удалить"
                        cancelText="Отмена"
                        okButtonProps={{ danger: true }}
                        onConfirm={() => removeElement(r)}
                      >
                        <Button size="small" type="text" danger icon={<DeleteOutlined />} />
                      </Popconfirm>
                    </Space>
                  ),
                },
              ]
            : []),
        ]}
      />

      <Modal
        title="Новый элемент плана"
        open={modalOpen}
        onOk={submitModal}
        onCancel={() => setModalOpen(false)}
        okText="Сохранить"
        cancelText="Отмена"
      >
        <Form form={form} layout="vertical">
          <Form.Item name="code" label="Шифр (индекс)" rules={[{ required: true, message: 'Укажите шифр' }]}>
            <Input placeholder="МДК.01.01" />
          </Form.Item>
          <Form.Item name="name" label="Наименование" rules={[{ required: true, message: 'Укажите наименование' }]}>
            <Input placeholder="Разработка программных модулей" />
          </Form.Item>
          <Form.Item name="parentId" label="Родительский элемент">
            <Select
              showSearch
              optionFilterProp="label"
              options={parentOptions}
              placeholder="— корневой уровень —"
            />
          </Form.Item>
          <Form.Item name="totalHours" label="Общая нагрузка, ч">
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={
          attElement
            ? `Аттестация — ${attElement.code} ${attElement.name}`
            : 'Аттестация'
        }
        open={attOpen}
        onCancel={() => setAttOpen(false)}
        width={460}
        footer={
          <Space>
            <Button danger onClick={clearAtt} disabled={!attElement?.attestations.length}>
              Убрать аттестацию
            </Button>
            <Button onClick={() => setAttOpen(false)}>Отмена</Button>
            <Button type="primary" onClick={saveAtt}>
              Сохранить
            </Button>
          </Space>
        }
      >
        {attElement && (
          <Space direction="vertical" size={14} style={{ width: '100%' }}>
            <div>
              <div style={{ marginBottom: 6, fontSize: 13 }}>Семестр</div>
              <Select
                value={attSemester}
                onChange={setAttSemester}
                style={{ width: '100%' }}
                options={Array.from({ length: 8 }, (_, i) => ({ value: i + 1, label: `Семестр ${i + 1}` }))}
              />
            </div>
            <div>
              <div style={{ marginBottom: 6, fontSize: 13 }}>Форма аттестации</div>
              <Select
                value={attKind}
                onChange={setAttKind}
                style={{ width: '100%' }}
                options={FORM_OPTIONS_FULL}
              />
            </div>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              По предмету допускается только одна форма аттестации.
              {attElement.attestations.length > 0 && (
                <>
                  {' '}Сейчас: семестр {attElement.attestations[0].semester},{' '}
                  {FULL_LABEL[attElement.attestations[0].kind] || attElement.attestations[0].raw}.
                </>
              )}
            </Typography.Text>
          </Space>
        )}
      </Modal>

      <Drawer
        title="Журнал изменений"
        width={460}
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
      >
        {history.length === 0 ? (
          <Typography.Text type="secondary">Записей пока нет</Typography.Text>
        ) : (
          <Timeline
            items={history.map((h: any) => ({
              color: h.action === 'delete' ? 'red' : h.action === 'create' ? 'green' : 'blue',
              children: (
                <div>
                  <div style={{ fontSize: 13 }}>
                    <b>{h.user?.fullName || 'система'}</b> · {h.entity} · {h.action}
                    {h.entityId ? ` #${h.entityId}` : ''}
                  </div>
                  <div style={{ fontSize: 12, color: '#8c8c8c' }}>
                    {new Date(h.createdAt).toLocaleString('ru-RU')}
                  </div>
                  {h.details?.code && (
                    <div style={{ fontSize: 12, color: '#555' }}>шифр: {h.details.code}</div>
                  )}
                </div>
              ),
            }))}
          />
        )}
      </Drawer>
    </Card>
  );
}
