import { beforeEach, expect, it } from 'vitest';
import { useAppointmentStore, useUserStore } from '../src/lib/store';
import { getDoctorAppointmentsForDate, getDoctorsByCity, getNews, searchMedicines } from '../src/lib/supabase';
import { fake } from './supabase-fake';

beforeEach(() => {
  useUserStore.setState(useUserStore.getInitialState(), true);
  useAppointmentStore.getState().resetAppointment();
});

it('loads the profile for the signed-in user', async () => {
  fake.setUser({ id: 'u1' });
  fake.handlers.query = () => ({ data: { id: 'u1', name: 'Sam' }, error: null });
  await useUserStore.getState().loadUser();
  expect(useUserStore.getState()).toMatchObject({
    user: { id: 'u1' }, profile: { name: 'Sam' }, loading: false, error: null,
  });
  expect(fake.queries[0].calls).toContainEqual(['eq', 'id', 'u1']);
});

it('handles a signed-out start without looking up a profile', async () => {
  await useUserStore.getState().loadUser();
  expect(useUserStore.getState()).toMatchObject({ user: null, profile: null, loading: false });
  expect(fake.queries).toHaveLength(0);
});

it('resets a booking to the original duration and empty selections', () => {
  useAppointmentStore.setState({ selectedDoctor: { id: 'dr' }, selectedDate: new Date(), selectedTime: '12:00', duration: 60 });
  useAppointmentStore.getState().resetAppointment();
  expect(useAppointmentStore.getState()).toMatchObject({
    selectedDoctor: null, selectedDate: null, selectedTime: null, duration: 30,
  });
});

it('filters availability by doctor and the requested local calendar day', async () => {
  const day = new Date(2026, 4, 7, 10, 15);
  const timestamp = day.getTime();
  await getDoctorAppointmentsForDate('d1', day);
  expect(day.getTime()).toBe(timestamp);
  expect(fake.queries[0].calls).toEqual(expect.arrayContaining([
    ['eq', 'doctor_id', 'd1'],
    ['gte', 'appointment_date', new Date(2026, 4, 7).toISOString()],
    ['lte', 'appointment_date', new Date(2026, 4, 7, 23, 59, 59, 999).toISOString()],
  ]));
});

it('preserves public directory, medicine search and news queries', async () => {
  await getDoctorsByCity('Mesa');
  await searchMedicines('sample');
  await getNews();
  expect(fake.queries.map(q => q.table)).toEqual(['doctors', 'medicines', 'news']);
  expect(fake.queries[0].calls).toContainEqual(['eq', 'city', 'Mesa']);
  expect(fake.queries[1].calls).toContainEqual(['ilike', 'name', '%sample%']);
  expect(fake.queries[2].calls).toContainEqual(['order', 'created_at', { ascending: false }]);
});
