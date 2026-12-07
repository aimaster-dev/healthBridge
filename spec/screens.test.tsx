import { StrictMode, type ReactNode } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import AdminPanel from '../src/components/AdminPanel';
import AppointmentBooking from '../src/components/AppointmentBooking';
import Login from '../src/components/Login';
import MedicineSearch from '../src/components/MedicineSearch';
import Messaging from '../src/components/Messaging';
import Navbar from '../src/components/Navbar';
import Profile from '../src/components/Profile';
import VideoCallPage from '../src/components/VideoCallPage';
import { useAppointmentStore, useUserStore } from '../src/lib/store';
import { deferred, fake, type Result } from './supabase-fake';

vi.mock('../src/components/VideoCall', () => ({
  default: ({ channelName }: { channelName: string }) => <p>Joined {channelName}</p>,
}));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }));

const user = { id: 'u1', email: 'u1@example.invalid' };
const doctor = { id: 'd1', name: 'Dr River', specialty: 'General', rating: 4.5,
  city: 'Mesa', available: true, experience: 8 };
const ok = (data: unknown): Result => ({ data, error: null });
function mount(page: ReactNode) {
  return render(<MemoryRouter initialEntries={['/start']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <Routes>
      <Route path="/start" element={page} />
      <Route path="/login" element={<p>Login screen</p>} />
      <Route path="/" element={<p>Home screen</p>} />
    </Routes>
  </MemoryRouter>);
}

beforeEach(() => {
  useUserStore.setState(useUserStore.getInitialState(), true);
  useAppointmentStore.getState().resetAppointment();
});

it('validates empty credentials before contacting the auth service', async () => {
  const login = vi.spyOn(fake.handlers, 'login');
  mount(<Login />);
  fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));
  await screen.findByText('Email is required');
  expect(screen.getByText('Password is required')).toBeTruthy();
  expect(login).not.toHaveBeenCalled();
});

it('loads the signed-in profile and returns to the home page', async () => {
  fake.setUser(user);
  fake.handlers.query = () => ok({ id: user.id, name: 'Sam' });
  const login = vi.spyOn(fake.handlers, 'login');
  mount(<Login />);
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: user.email } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'test-only' } });
  fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));
  await screen.findByText('Home screen');
  expect(login).toHaveBeenCalledWith({ email: user.email, password: 'test-only' });
  expect(useUserStore.getState().profile).toMatchObject({ id: user.id, name: 'Sam' });
});

it('shows account links for auth events and cleans up the listener on unmount', async () => {
  const page = mount(<StrictMode><Navbar /></StrictMode>);
  await screen.findAllByRole('link', { name: 'Login' });
  expect(fake.listeners.size).toBe(1);
  act(() => fake.emit('SIGNED_IN', user));
  expect(screen.getAllByRole('link', { name: 'Profile' })[0].getAttribute('href')).toBe('/profile');
  act(() => fake.emit('SIGNED_OUT', null));
  expect(screen.queryByRole('link', { name: 'Profile' })).toBeNull();
  page.unmount();
  expect(fake.listeners.size).toBe(0);
});

it('redirects a guest away from the profile without querying patient data', async () => {
  mount(<Profile />);
  await screen.findByText('Login screen');
  expect(fake.queries).toHaveLength(0);
});

it('shows an unavailable slot as taken and leaves adjacent slots open', async () => {
  const start = new Date();
  start.setDate(start.getDate() + 1);
  start.setHours(10, 0, 0, 0);
  fake.handlers.query = q => q.table === 'doctors' ? ok([doctor]) :
    ok([{ appointment_date: start.toISOString(), duration_minutes: 60 }]);
  mount(<AppointmentBooking />);
  fireEvent.click(await screen.findByText(doctor.name));
  fireEvent.click(screen.getByText('Tomorrow'));
  await screen.findByText('09:30');
  expect(screen.queryByText('10:00')).toBeNull();
  expect(screen.queryByText('10:30')).toBeNull();
  expect(screen.getByText('11:00')).toBeTruthy();
  expect(fake.queries[1].calls).toContainEqual(['eq', 'doctor_id', doctor.id]);
});

it('does not offer an unverified slot when the availability query fails', async () => {
  const toast = (await import('react-hot-toast')).default;
  fake.handlers.query = q => q.table === 'doctors' ? ok([doctor]) :
    { data: null, error: { message: 'fixture unavailable' } };
  mount(<AppointmentBooking />);
  fireEvent.click(await screen.findByText(doctor.name));
  fireEvent.click(screen.getByText('Tomorrow'));
  await waitFor(() => expect(toast.error).toHaveBeenCalled());
  expect(screen.queryByText('09:00')).toBeNull();
});

it('renders delayed search results without a real medicine service', async () => {
  const pending = deferred<Result>();
  fake.handlers.query = () => pending.promise;
  mount(<MedicineSearch />);
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'sample' } });
  fireEvent.click(screen.getByRole('button', {name: 'Search'}));
  expect(screen.getByText(/looking up your results/i)).toBeTruthy();
  pending.resolve(ok([{id: 'm1', name: 'Sample product', description: 'Fixture', price: 3, available: true}]));
  await screen.findByText('Sample product');
  expect(screen.getByText('$3.00')).toBeTruthy();
});

it('lists available doctors and displays a selected conversation', async () => {
  fake.setUser(user);
  useUserStore.setState({user, loading: false});
  fake.handlers.query = q => q.table === 'doctors' ? ok([doctor]) :
    ok([{ id: 'msg', content: 'Example message', is_from_doctor: true, created_at: '2026-01-01T00:00:00Z' }]);
  mount(<Messaging />);
  fireEvent.click(await screen.findByText(doctor.name));
  await screen.findByText('Example message');
  expect(fake.queries[0].calls).toContainEqual(['eq', 'available', true]);
  expect(fake.queries[1].calls).toContainEqual(['eq', 'doctor_id', doctor.id]);
});

it('requires login before a guest can enter a video room', async () => {
  useUserStore.setState({loading: false});
  mount(<VideoCallPage />);
  const input = screen.getByPlaceholderText('Enter room ID');
  fireEvent.change(input, { target: { value: 'guest-room' } });
  fireEvent.submit(input.closest('form')!);
  await screen.findByText('Login screen');
  expect(screen.queryByText('Joined guest-room')).toBeNull();
});

it('opens a room for a signed-in user without touching a camera', async () => {
  useUserStore.setState({ user, loading: false });
  mount(<VideoCallPage />);
  const input = screen.getByPlaceholderText('Enter room ID');
  fireEvent.change(input, { target: { value: 'room-17' } });
  fireEvent.submit(input.closest('form')!);
  await screen.findByText('Joined room-17');
});

const visit = { id: 'v1', status: 'pending', appointment_date: '2026-05-05T15:00:00Z', duration_minutes: 30 };

it.each(['row', 'array'])('shows the patient’s joined doctor from a %s response', async shape => {
  fake.setUser(user);
  const provider = {name: 'Jordan', specialty: 'General'};
  fake.handlers.query = q => {
    if (q.table === 'profiles') return ok({id: user.id, name: 'Sample User'});
    if (q.table === 'doctor_profiles') return ok(null);
    return ok([{...visit, doctor: shape === 'row' ? provider : [provider]}]);
  };
  mount(<Profile />);
  await screen.findByText('Dr. Jordan');
  expect(fake.queries.find(q => q.table === 'appointments')?.calls)
    .toContainEqual(['eq', 'user_id', user.id]);
});

it('renders admin visit rows when a related user or doctor is missing', async () => {
  fake.setUser(user);
  fake.handlers.query = q => q.table === 'profiles' ? ok({ is_admin:true }) :
    ok([{ ...visit, users: [], doctors: null }]);
  mount(<AdminPanel />);
  await screen.findByText('Unknown user');
  expect(screen.getByText('Unknown doctor')).toBeTruthy();
});
