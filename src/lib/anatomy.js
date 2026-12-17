/**
 * Body-plan facts behind the anatomy mode.
 *
 * These are the numbers the stats mode never touches — legs, projectile speed,
 * weapon damage — so the two modes can't be solved the same way. The list lives
 * here rather than in the game store because the menu also reads it, to count
 * how many distinct body facts the mode can show.
 */

/** The displayed facts, in reveal order, each turning a hero's stats into text. */
export const ANATOMY_FIELDS = [
  { key: 'legs', label: 'Ног', text: (st) => (st.legs === 0 ? 'ни одной' : String(st.legs)) },
  {
    key: 'attackType',
    label: 'Тип атаки',
    text: (st) => (st.attackType === 'Melee' ? 'Ближний бой' : 'Дальний бой'),
  },
  { key: 'attackRange', label: 'Дальность атаки', text: (st) => String(st.attackRange) },
  {
    key: 'projectileSpeed',
    label: 'Скорость снаряда',
    text: (st) => (st.projectileSpeed > 0 ? String(st.projectileSpeed) : 'нет снаряда'),
  },
  { key: 'weaponDamage', label: 'Урон оружия', text: (st) => String(st.weaponDamage) },
];

/** The facts for one hero, in reveal order. */
export function anatomyFactsFor(hero) {
  if (!hero) return [];
  const st = hero.stats;
  return ANATOMY_FIELDS.map((field) => ({
    key: field.key,
    label: field.label,
    text: field.text(st),
  }));
}
