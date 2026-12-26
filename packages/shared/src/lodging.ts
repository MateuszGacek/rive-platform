export const lodging = {
  studio: 'Studio',
  apartament: 'Apartament',
  double: 'Pokój dwuosobowy',
  standard: 'Pokój dwuosobowy typu Standard',
  garden: 'Pokój dwuosobowy z widokiem na ogród',
  deluxe: 'Pokój dwuosobowy typu Deluxe',
  cabin: 'Domek z 1 sypialnią',
  chalet: 'Domek',
}

export const poolIds = Object.keys(lodging) as (keyof typeof lodging)[]
