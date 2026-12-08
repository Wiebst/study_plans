import { Button, Card, Form, Input, Typography, App as AntApp, Divider, Space, Tag } from 'antd';
import { LockOutlined, UserOutlined } from '@ant-design/icons';
import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { useLoginMutation } from '../app/api';
import { setAuth } from '../app/store';

export default function LoginPage() {
  const [login, { isLoading }] = useLoginMutation();
  const dispatch = useDispatch();
  const { message } = AntApp.useApp();
  const [error, setError] = useState('');

  const onFinish = async (values: { login: string; password: string }) => {
    setError('');
    try {
      const res = await login(values).unwrap();
      dispatch(setAuth(res));
      message.success(`Добро пожаловать, ${res.user.fullName}`);
    } catch (e: any) {
      setError(e?.data?.message || 'Не удалось войти');
    }
  };

  return (
    <div className="login-wrap">
      <Card className="login-card" styles={{ body: { padding: 28 } }}>
        <Typography.Title level={4} style={{ marginBottom: 4 }}>
          ИС «Учебные планы»
        </Typography.Title>
        <Typography.Text type="secondary">
          Вход в систему редактирования учебных планов
        </Typography.Text>

        <Form layout="vertical" onFinish={onFinish} style={{ marginTop: 20 }} size="large">
          <Form.Item name="login" rules={[{ required: true, message: 'Введите логин' }]}>
            <Input prefix={<UserOutlined />} placeholder="Логин" autoFocus />
          </Form.Item>
          <Form.Item name="password" rules={[{ required: true, message: 'Введите пароль' }]}>
            <Input.Password prefix={<LockOutlined />} placeholder="Пароль" />
          </Form.Item>
          {error && (
            <Typography.Text type="danger" style={{ display: 'block', marginBottom: 12 }}>
              {error}
            </Typography.Text>
          )}
          <Button type="primary" htmlType="submit" block loading={isLoading}>
            Войти
          </Button>
        </Form>

        <Divider style={{ margin: '18px 0 12px' }} plain>
          демо-доступы
        </Divider>
        <Space wrap size={6}>
          <Tag>admin / admin123</Tag>
          <Tag>editor / editor123</Tag>
          <Tag>viewer / viewer123</Tag>
        </Space>
      </Card>
    </div>
  );
}
