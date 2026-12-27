/** Малюнок європейського порту з кораблями гравця. */

const HOUSE_POSITIONS = [40, 110, 170, 250, 320, 640, 720, 790, 870, 930];
const WALL_COLORS = ['#efe3c8', '#d9b48b', '#f6efe0'];
const ROOF_COLORS = ['#a5512f', '#8d3f2b'];

function house(x: number, index: number): string {
  const height = 48 + ((index * 37) % 40);
  const top = 140 - height;
  return `
    <path fill="${WALL_COLORS[index % 3]}" d="M${x} ${top}h56v${height}h-56z"/>
    <path fill="${ROOF_COLORS[index % 2]}" d="M${x - 5} ${top}l33-26 33 26z"/>
    <path fill="#35565a" d="M${x + 10} ${top + 12}h10v13h-10zM${x + 34} ${top + 12}h10v13h-10z"/>`;
}

function ship(index: number, flagColor: string): string {
  const x = 500 + index * 90;
  return `
    <path fill="#7a4a2b" d="M${x - 42} 132h92l-14 20h-66z"/>
    <path stroke="#4b3526" stroke-width="3" d="M${x - 14} 132V62M${x + 20} 132V70"/>
    <path fill="#fbf7ea" d="M${x - 34} 72h40q8 22 0 46h-40q8-24 0-46zM${x + 8} 80h32q6 18 0 38h-32q6-20 0-38z"/>
    <path fill="${flagColor}" d="M${x - 14} 58h20l-6 5 6 5h-20z"/>`;
}

export function portPicture(shipCount: number, flagColor: string): string {
  const ships = Array.from({ length: Math.min(5, shipCount) }, (_, i) => ship(i, flagColor));
  return `
    <svg class="port" viewBox="0 0 1000 170" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="port-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#7fc4c9"/><stop offset="1" stop-color="#f7dcb0"/>
        </linearGradient>
      </defs>
      <path fill="url(#port-sky)" d="M0 0h1000v170H0z"/>
      <path fill="#8fb3ae" d="M0 105q120-40 260-14t300-10 440 6v83H0z"/>
      ${HOUSE_POSITIONS.map(house).join('')}
      <path fill="#efe3c8" d="M400 38h40v102h-40z"/>
      <path fill="#35565a" d="M396 38l24-34 24 34z"/>
      <path fill="#1f7f86" d="M0 138h1000v32H0z"/>
      ${ships.join('')}
    </svg>`;
}
