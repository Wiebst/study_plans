import {
  App as AntApp,
  Button,
  Card,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Switch,
  Table,
  Tag,
} from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { useState } from 'react';
import { useCreateUserMutation, useGetUsersQuery, useUpdateUserMutation } from '../app/api';

const ROLE_OPTIONS = [
  { value: 'ADMIN', label: 'Администратор' },
  { value: 'EDITOR', label: 'Редактор' },
  { value: 'VIEWER', label: 'Наблюдатель' },
];

const ROLE_COLOR: Record<string, string> = {
  ADMIN: 'gold',
  EDITOR: 'blue',
  VIEWER: 'default',
};

export default function UsersPage() {
  const { message } = AntApp.useApp();
  const { data = [], isLoading } = useGetUsersQuery();
  const [createUser] = useCreateUserMutation();
  const [updateUser] = useUpdateUserMutation();
  const [open, setOpen] = useState(false);
  const [form] = Form.useForm();

  const submit = async () => {
    const values = await form.validateFields();
    try {
      await createUser(values).unwrap();
      message.success('Пользователь создан');
      setOpen(false);
      form.resetFields();
    } catch (e: any) {
      message.error(e?.data?.message || 'Не удалось создать пользователя');
    }
  };

  return (
    <Card
      title="Пользователи системы"
      extra={
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setOpen(true)}>
          Добавить
        </Button>
      }
    >
      <Table
        rowKey="id"
        size="small"
        loading={isLoading}
        dataSource={data}
        pagination={false}
        columns={[
          { title: 'Логин', dataIndex: 'login', width: 150 },
          { title: 'ФИО', dataIndex: 'fullName' },
          {
            title: 'Роль',
            dataIndex: 'role',
            width: 170,
            render: (v, r) => (
              <Select
                size="small"
                value={v}
                style={{ width: 150 }}
                options={ROLE_OPTIONS}
                onChange={async (role) => {
                  await updateUser({ id: r.id, patch: { role } }).unwrap();
                  message.success('Роль изменена');
                }}
              />
            ),
          },
          {
            title: 'Активен',
            dataIndex: 'isActive',
            width: 110,
            render: (v, r) => (
              <Switch
                size="small"
                checked={v}
                onChange={async (isActive) => {
                  await updateUser({ id: r.id, patch: { isActive } }).unwrap();
                }}
              />
            ),
          },
          {
            title: '',
            width: 130,
            render: (_, r) => (
              <Tag color={ROLE_COLOR[r.role]}>{r.role}</Tag>
            ),
          },
        ]}
      />

      <Modal
        title="Новый пользователь"
        open={open}
        onOk={submit}
        onCancel={() => setOpen(false)}
        okText="Создать"
        cancelText="Отмена"
      >
        <Form form={form} layout="vertical" initialValues={{ role: 'EDITOR' }}>
          <Form.Item name="login" label="Логин" rules={[{ required: true, min: 3 }]}>
            <Input placeholder="ivanov" />
          </Form.Item>
          <Form.Item name="fullName" label="ФИО" rules={[{ required: true }]}>
            <Input placeholder="Иванов Иван Иванович" />
          </Form.Item>
          <Form.Item name="password" label="Пароль" rules={[{ required: true, min: 5 }]}>
            <Input.Password />
          </Form.Item>
          <Form.Item name="role" label="Роль" rules={[{ required: true }]}>
            <Select options={ROLE_OPTIONS} />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  );
}
