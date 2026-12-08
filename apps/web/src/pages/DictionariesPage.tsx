import {
  App as AntApp,
  Button,
  Card,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
} from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import { useState } from 'react';
import {
  useCreateSubtypeMutation,
  useCreateTypeMutation,
  useDeleteSubtypeMutation,
  useDeleteTypeMutation,
  useGetDictionariesQuery,
  useUpdateSubtypeMutation,
  useUpdateTypeMutation,
} from '../app/api';

export default function DictionariesPage() {
  const { message } = AntApp.useApp();
  const { data, isLoading } = useGetDictionariesQuery();
  const [createType] = useCreateTypeMutation();
  const [updateType] = useUpdateTypeMutation();
  const [deleteType] = useDeleteTypeMutation();
  const [createSubtype] = useCreateSubtypeMutation();
  const [updateSubtype] = useUpdateSubtypeMutation();
  const [deleteSubtype] = useDeleteSubtypeMutation();

  const [typeModal, setTypeModal] = useState<{ open: boolean; edit?: any }>({ open: false });
  const [subModal, setSubModal] = useState<{ open: boolean; edit?: any }>({ open: false });
  const [typeForm] = Form.useForm();
  const [subForm] = Form.useForm();

  const submitType = async () => {
    const values = await typeForm.validateFields();
    try {
      if (typeModal.edit) await updateType({ id: typeModal.edit.id, patch: values }).unwrap();
      else await createType(values).unwrap();
      message.success('Сохранено');
      setTypeModal({ open: false });
    } catch (e: any) {
      message.error(e?.data?.message || 'Ошибка сохранения');
    }
  };

  const submitSub = async () => {
    const values = await subForm.validateFields();
    try {
      if (subModal.edit) await updateSubtype({ id: subModal.edit.id, patch: values }).unwrap();
      else await createSubtype(values).unwrap();
      message.success('Сохранено');
      setSubModal({ open: false });
    } catch (e: any) {
      message.error(e?.data?.message || 'Ошибка сохранения');
    }
  };

  return (
    <div className="dict-grid">
      <Card
        title="Типы элементов (циклы)"
        extra={
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => {
              typeForm.resetFields();
              setTypeModal({ open: true });
            }}
          >
            Добавить
          </Button>
        }
      >
        <Table
          rowKey="id"
          size="small"
          loading={isLoading}
          dataSource={data?.types || []}
          pagination={false}
          columns={[
            { title: 'Код', dataIndex: 'code', width: 130 },
            { title: 'Наименование', dataIndex: 'name' },
            {
              title: 'Исп.',
              dataIndex: 'usedCount',
              width: 70,
              align: 'center',
              render: (v) => <Tag>{v ?? 0}</Tag>,
            },
            {
              title: '',
              width: 90,
              render: (_, r) => (
                <Space size={2}>
                  <Button
                    size="small"
                    type="text"
                    icon={<EditOutlined />}
                    onClick={() => {
                      typeForm.setFieldsValue(r);
                      setTypeModal({ open: true, edit: r });
                    }}
                  />
                  <Popconfirm
                    title="Удалить тип?"
                    okText="Удалить"
                    cancelText="Отмена"
                    okButtonProps={{ danger: true }}
                    onConfirm={async () => {
                      try {
                        await deleteType(r.id).unwrap();
                        message.success('Удалено');
                      } catch (e: any) {
                        message.error(e?.data?.message || 'Нельзя удалить');
                      }
                    }}
                  >
                    <Button size="small" type="text" danger icon={<DeleteOutlined />} />
                  </Popconfirm>
                </Space>
              ),
            },
          ]}
        />
      </Card>

      <Card
        title="Подтипы элементов"
        extra={
          <Button
            icon={<PlusOutlined />}
            onClick={() => {
              subForm.resetFields();
              setSubModal({ open: true });
            }}
          >
            Добавить
          </Button>
        }
      >
        <Table
          rowKey="id"
          size="small"
          loading={isLoading}
          dataSource={data?.subtypes || []}
          pagination={{ pageSize: 12, showSizeChanger: false }}
          columns={[
            { title: 'Код', dataIndex: 'code', width: 110 },
            { title: 'Наименование', dataIndex: 'name' },
            {
              title: 'Тип',
              dataIndex: 'typeId',
              width: 130,
              render: (v) => data?.types.find((t) => t.id === v)?.code || '—',
            },
            {
              title: '',
              width: 90,
              render: (_, r) => (
                <Space size={2}>
                  <Button
                    size="small"
                    type="text"
                    icon={<EditOutlined />}
                    onClick={() => {
                      subForm.setFieldsValue(r);
                      setSubModal({ open: true, edit: r });
                    }}
                  />
                  <Popconfirm
                    title="Удалить подтип?"
                    okText="Удалить"
                    cancelText="Отмена"
                    okButtonProps={{ danger: true }}
                    onConfirm={async () => {
                      try {
                        await deleteSubtype(r.id).unwrap();
                        message.success('Удалено');
                      } catch (e: any) {
                        message.error(e?.data?.message || 'Нельзя удалить');
                      }
                    }}
                  >
                    <Button size="small" type="text" danger icon={<DeleteOutlined />} />
                  </Popconfirm>
                </Space>
              ),
            },
          ]}
        />
      </Card>

      <Modal
        title={typeModal.edit ? 'Изменить тип' : 'Новый тип'}
        open={typeModal.open}
        onOk={submitType}
        onCancel={() => setTypeModal({ open: false })}
        okText="Сохранить"
        cancelText="Отмена"
      >
        <Form form={typeForm} layout="vertical">
          <Form.Item name="code" label="Код" rules={[{ required: true }]}>
            <Input placeholder="ОГСЭ.00" />
          </Form.Item>
          <Form.Item name="name" label="Наименование" rules={[{ required: true }]}>
            <Input placeholder="Общий гуманитарный и социально-экономический цикл" />
          </Form.Item>
          <Form.Item name="sortOrder" label="Порядок вывода">
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={subModal.edit ? 'Изменить подтип' : 'Новый подтип'}
        open={subModal.open}
        onOk={submitSub}
        onCancel={() => setSubModal({ open: false })}
        okText="Сохранить"
        cancelText="Отмена"
      >
        <Form form={subForm} layout="vertical">
          <Form.Item name="typeId" label="Тип" rules={[{ required: true }]}>
            <Select
              options={(data?.types || []).map((t) => ({ value: t.id, label: `${t.code} — ${t.name}` }))}
            />
          </Form.Item>
          <Form.Item name="code" label="Код" rules={[{ required: true }]}>
            <Input placeholder="БУП.00" />
          </Form.Item>
          <Form.Item name="name" label="Наименование" rules={[{ required: true }]}>
            <Input placeholder="Базовые учебные предметы" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
