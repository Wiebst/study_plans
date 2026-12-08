import { Layout, Menu, Space, Tag, Dropdown, Button } from 'antd';
import {
  DatabaseOutlined,
  FileTextOutlined,
  LogoutOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { useDispatch, useSelector } from 'react-redux';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { logout, RootState } from './app/store';
import LoginPage from './pages/LoginPage';
import PlansPage from './pages/PlansPage';
import PlanEditorPage from './pages/PlanEditorPage';
import DictionariesPage from './pages/DictionariesPage';
import UsersPage from './pages/UsersPage';

const ROLE_LABEL: Record<string, string> = {
  ADMIN: 'Администратор',
  EDITOR: 'Редактор',
  VIEWER: 'Наблюдатель',
};

export default function App() {
  const { token, user } = useSelector((s: RootState) => s.auth);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();

  if (!token) return <LoginPage />;

  const isAdmin = user?.role === 'ADMIN';
  const items = [
    { key: '/plans', icon: <FileTextOutlined />, label: 'Учебные планы' },
    ...(isAdmin
      ? [
          { key: '/dictionaries', icon: <DatabaseOutlined />, label: 'Справочники' },
          { key: '/users', icon: <TeamOutlined />, label: 'Пользователи' },
        ]
      : []),
  ];

  const selected = items.find((i) => location.pathname.startsWith(i.key))?.key ?? '/plans';

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Layout.Sider theme="light" width={232} style={{ borderRight: '1px solid #eee' }}>
        <div style={{ padding: '18px 18px 10px', fontWeight: 700, fontSize: 15, lineHeight: 1.3 }}>
          ИС «Учебные планы»
          <div style={{ fontSize: 11, color: '#8c8c8c', fontWeight: 400 }}>
            Академия ТОП · CRM
          </div>
        </div>
        <Menu
          mode="inline"
          selectedKeys={[selected]}
          items={items}
          onClick={({ key }) => navigate(key)}
          style={{ borderInlineEnd: 'none' }}
        />
      </Layout.Sider>

      <Layout>
        <Layout.Header
          style={{
            background: '#fff',
            borderBottom: '1px solid #eee',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            padding: '0 20px',
            gap: 12,
          }}
        >
          <Tag color={isAdmin ? 'gold' : user?.role === 'EDITOR' ? 'blue' : 'default'}>
            {ROLE_LABEL[user?.role || 'VIEWER']}
          </Tag>
          <Dropdown
            menu={{
              items: [
                {
                  key: 'logout',
                  icon: <LogoutOutlined />,
                  label: 'Выйти',
                  onClick: () => {
                    dispatch(logout());
                    navigate('/');
                  },
                },
              ],
            }}
          >
            <Button type="text" icon={<UserOutlined />}>
              {user?.fullName}
            </Button>
          </Dropdown>
        </Layout.Header>

        <Layout.Content style={{ padding: 20 }}>
          <Routes>
            <Route path="/plans" element={<PlansPage />} />
            <Route path="/plans/:id" element={<PlanEditorPage />} />
            <Route path="/dictionaries" element={isAdmin ? <DictionariesPage /> : <Navigate to="/plans" />} />
            <Route path="/users" element={isAdmin ? <UsersPage /> : <Navigate to="/plans" />} />
            <Route path="*" element={<Navigate to="/plans" />} />
          </Routes>
        </Layout.Content>
      </Layout>
    </Layout>
  );
}
