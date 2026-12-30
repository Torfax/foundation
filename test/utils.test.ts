import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DateUtil, ZodUtils } from '../src/utils';
import { DayOfWeek } from '../src/types/DayOfWeek';

const zona = 'America/El_Salvador';

test('los minutos del día se leen en la zona indicada, no en la del proceso', () => {
  assert.equal(DateUtil.dateToMinutes(new Date('2026-10-04T18:00:00.000Z'), zona), 720);
  // La medianoche es 0, no 24:00.
  assert.equal(DateUtil.dateToMinutes(new Date('2026-10-04T06:00:00.000Z'), zona), 0);
  // Una zona que no va en horas enteras.
  assert.equal(DateUtil.dateToMinutes(new Date('2026-10-04T00:00:00.000Z'), 'Asia/Kolkata'), 330);
});

test('el día de la semana también: el domingo a las 20:00 de allá ya es lunes en UTC', () => {
  const domingoNoche = new Date('2026-10-05T02:00:00.000Z');
  assert.equal(DateUtil.getDayOfWeek(domingoNoche, zona), DayOfWeek.SUNDAY);
  assert.equal(DateUtil.getDayOfWeek(domingoNoche, 'UTC'), DayOfWeek.MONDAY);
  assert.equal(DateUtil.isDayAllowed(domingoNoche, [DayOfWeek.SUNDAY], zona), true);
  assert.equal(DateUtil.isTimeInRange(domingoNoche, '19:30', '20:00', zona), true);
  assert.equal(DateUtil.isTimeInRange(domingoNoche, '20:01', '21:00', zona), false);
});

test('sin zona, la del proceso, como siempre', () => {
  const fecha = new Date(2026, 5, 15, 9, 30);
  assert.equal(DateUtil.dateToMinutes(fecha), 570);
  assert.equal(DateUtil.getDayOfWeek(fecha), DayOfWeek.MONDAY);
});

test('una fecha sola tiene que existir en el calendario', () => {
  assert.equal(ZodUtils.dateOnlyStringSchema.parse('2028-02-29'), '2028-02-29');
  assert.throws(() => ZodUtils.dateOnlyStringSchema.parse('2026-06-31'));
  assert.throws(() => ZodUtils.dateOnlyStringSchema.parse('2026-02-29'));
});
