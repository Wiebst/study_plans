import {
  App as AntApp,
  Button,
  Card,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  Upload,
} from 'antd';
import {
  CopyOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  InboxOutlined,
  PlusOutlined,
  ReloadOutlined,
  UploadOutlined,
} from '@ant-design/icons';
import { useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { RootState } from '../app/store';
import {
  useCopyPlanMutation,
  useCreatePlanMutation,
  useDeletePlanMutation,
  useGetPlansQuery,
  useUpdatePlanMutation,
} from '../app/api';

export default function PlansPage() {
  const { message } = AntApp.useApp();
  const navigate = useNavigate();
  const token = useSelector((s: RootState) => s.auth.token);
  const role = useSelector((s: RootState) => s.auth.user?.role);
  const canEdit = role !== 'VIEWER';

  const [search, setSearch] = useState('');
  const [archived, setArchived] = useState<string>('false');
  const { data = [], isFetching, refetch } = useGetPlansQuery({ search, archived });

  const [createPlan, { isLoading: creating }] = useCreatePlanMutation();
  const [copyPlan] = useCopyPlanMutation();
  const [deletePlan] = useDeletePlanMutation();
  const [updatePlan] = useUpdatePlanMutation();

  const [createOpen, setCreateOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [form] = Form.useForm();

  const totalElements = useMemo(
    () => data.reduce((sum, p) => sum + p.elementsCount, 0),
    [data],
  );

  const doCreate = async () => {
    const values = await form.validateFields();
    const res = await createPlan(values).unwrap();
    message.success('Учебный план создан');
    setCreateOpen(false);
    form.resetFields();
    navigate(`/plans/${res.id}`);
  };

  const doImport = async () => {
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/plans/import', {
        method: 'POST',
        headers: { authorization: `Bearer ${token}` },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        const detail = Array.isArray(data?.message) ? data.message.join('; ') : data?.message;
        throw new Error(detail || 'Ошибка импорта');
      }
      message.success(`Импортировано элементов: ${data.elementsCount}`);
      if (data.warnings?.length) {
        message.warning(data.warnings.join('; '), 6);
      }
      setImportOpen(false);
      setFile(null);
      navigate(`/plans/${data.planId}`);
    } catch (e: any) {
      message.error(e.message || 'Не удалось импортировать файл');
    } finally {
      setUploading(false);
    }
  };

  const download = async (id: number, specialty: string) => {
    const res = await fetch(`/api/plans/${id}/export`, {
      headers: { authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      message.error('Не удалось выгрузить файл');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Учебный план ${specialty}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Card styles={{ body: { padding: 16 } }}>
      <div className="plan-header" style={{ marginBottom: 16 }}>
        <Space size={12}>
          <Typography.Title level={5} style={{ margin: 0 }}>
            Учебные планы
          </Typography.Title>
          <Tag color="blue">{data.length} планов</Tag>
          <Tag>{totalElements} элементов</Tag>
        </Space>
        <Space wrap>
          <Input.Search
            placeholder="Поиск по специальности"
            allowClear
            style={{ width: 260 }}
            onSearch={setSearch}
          />
          <Select
            value={archived}
            onChange={setArchived}
            style={{ width: 150 }}
            options={[
              { value: 'false', label: 'Активные' },
              { value: 'true', label: 'Архив' },
              { value: '', label: 'Все' },
            ]}
          />
          <Button icon={<ReloadOutlined />} onClick={() => refetch()} />
          {canEdit && (
            <>
              <Button icon={<UploadOutlined />} onClick={() => setImportOpen(true)}>
                Импорт из Excel
              </Button>
              <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreateOpen(true)}>
                Создать
              </Button>
            </>
          )}
        </Space>
      </div>
      <Table
        rowKey="id"
        loading={isFetching}
        dataSource={data}
        pagination={{ pageSize: 20, showSizeChanger: false }}
        onRow={(r) => ({ onDoubleClick: () => navigate(`/plans/${r.id}`) })}
        columns={[
          {
            title: 'Специальность',
            dataIndex: 'specialty',
            render: (v, r) => (
              <Typography.Link onClick={() => navigate(`/plans/${r.id}`)}>{v}</Typography.Link>
            ),
          },
          { title: 'Учебный год', dataIndex: 'academicYear', width: 130 },
          {
            title: 'Элементов',
            dataIndex: 'elementsCount',
            width: 110,
            align: 'center',
            render: (v) => <Tag>{v}</Tag>,
          },
          {
            title: 'Изменён',
            dataIndex: 'updatedAt',
            width: 170,
            render: (v) => new Date(v).toLocaleString('ru-RU'),
          },
          {
            title: 'Статус',
            dataIndex: 'isArchived',
            width: 110,
            render: (v) => (v ? <Tag color="default">архив</Tag> : <Tag color="green">активен</Tag>),
          },
          {
            title: 'Действия',
            width: 300,
            render: (_, r) => (
              <Space size={4}>
                <Button size="small" onClick={() => navigate(`/plans/${r.id}`)}>
                  Открыть
                </Button>
                <Button
                  size="small"
                  icon={<DownloadOutlined />}
                  onClick={() => download(r.id, r.specialty)}
                />
                {canEdit && (
                  <>
                    <Button
                      size="small"
                      icon={<CopyOutlined />}
                      title="Копировать"
                      onClick={async () => {
                        const res = await copyPlan(r.id).unwrap();
                        message.success('План скопирован');
                        navigate(`/plans/${res.id}`);
                      }}
                    />
                    <Button
                      size="small"
                      icon={<EditOutlined />}
                      title={r.isArchived ? 'Вернуть из архива' : 'В архив'}
                      onClick={async () => {
                        await updatePlan({ id: r.id, patch: { isArchived: !r.isArchived } }).unwrap();
                        message.success(r.isArchived ? 'План восстановлен' : 'План отправлен в архив');
                      }}
                    />
                    <Popconfirm
                      title="Удалить учебный план?"
                      description="Все элементы плана будут удалены безвозвратно."
                      okText="Удалить"
                      cancelText="Отмена"
                      okButtonProps={{ danger: true }}
                      onConfirm={async () => {
                        await deletePlan(r.id).unwrap();
                        message.success('План удалён');
                      }}
                    >
                      <Button size="small" danger icon={<DeleteOutlined />} />
                    </Popconfirm>
                  </>
                )}
              </Space>
            ),
          },
        ]}
      />

      <Modal
        title="Новый учебный план"
        open={createOpen}
        onOk={doCreate}
        confirmLoading={creating}
        onCancel={() => setCreateOpen(false)}
        okText="Создать"
        cancelText="Отмена"
      >
        <Form form={form} layout="vertical" initialValues={{ academicYear: '2024/2025' }}>
          <Form.Item
            name="specialty"
            label="Специальность"
            rules={[{ required: true, message: 'Укажите специальность' }]}
          >
            <Input placeholder="09.02.07 Информационные системы и программирование" />
          </Form.Item>
          <Form.Item
            name="academicYear"
            label="Учебный год"
            rules={[{ required: true, message: 'Укажите учебный год' }]}
          >
            <Input placeholder="2024/2025" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="Импорт учебного плана из Excel"
        open={importOpen}
        onOk={doImport}
        okText="Загрузить"
        cancelText="Отмена"
        confirmLoading={uploading}
        okButtonProps={{ disabled: !file }}
        onCancel={() => {
          setImportOpen(false);
          setFile(null);
        }}
      >
        <Upload.Dragger
          accept=".xlsx"
          maxCount={1}
          beforeUpload={(f) => {
            setFile(f);
            return false;
          }}
          onRemove={() => setFile(null)}
          fileList={file ? ([{ uid: '1', name: file.name, status: 'done' }] as any) : []}
        >
          <p className="ant-upload-drag-icon">
            <InboxOutlined />
          </p>
          <p className="ant-upload-text">Перетащите файл .xlsx или нажмите для выбора</p>
          <p className="ant-upload-hint">
            Система распознает структуру учебного плана: индексы, часы по семестрам и формы аттестации
          </p>
        </Upload.Dragger>
      </Modal>
    </Card>
  );
}
