# Chess Duel mechanics

[Русская версия](mechanics.ru.md) · [Back to README](../README.md)

This is the detailed reference. The short rules are in the game itself (`H` or the menu).
If a number here ever disagrees with the game, the game is right: all balance lives in [`js/data.js`](../js/data.js), and the formulas are in [`js/engine.js`](../js/engine.js).

## Turns and action points

- One piece acts per turn. Once it has done anything, no other piece can act until the next turn.
- Steps, shots and abilities all cost AP and can be mixed in any order.
- At the start of your turn every piece of yours gets back half its maximum AP.
- Road makes a step cheaper (×0.75); bog, rubble and bushes make it dearer (×1.5). A diagonal step costs ×1.5. Water is impassable except by bridge.
- Movement stops when a new enemy comes into view.

| Piece | Role | HP | Armour | AP | Step, AP | Vision | Power line |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Pawn | Rifleman | 45 | 0 | 48 | 4 | 15 | — |
| Knight | Assault | 75 | 3 | 60 | 4 | 15 | — |
| Bishop | Sniper | 50 | 0 | 50 | 4 | 21 | diagonals |
| Rook | Heavy | 110 | 6 | 50 | 5 | 15 | ranks and files |
| Queen | Elite | 100 | 4 | 66 | 4 | 17 | both |
| King | Commander | 100 | 2 | 40 | 5 | 14 | — |

The knight's L-shaped leap costs 8 AP and ignores anything in between.

## Line of fire

Walls, rocks and statues are **tall**: they stop bullets and sight completely, for every piece. Everything else is **low** and can be fired over or through.

| Obstacle | Durability | Fire passes through | Cover |
| --- | ---: | ---: | ---: |
| Tree | 40 | yes, −10 on the way | −22 |
| Bush | 5 | yes, −5 on the way | −12 when standing inside |
| Rock | 160 | no | −42 |
| Fallen statue | 90 | no | −42 |
| Wall | 60 | no | −42 |
| Window | 25 | yes | −22 |
| Crates | 35 | yes | −22 |
| Sandbags | 55 | yes | −22 |
| Fuel barrel | 10 | yes | −22 |

- Trees and bushes on the way reduce accuracy, but those next to the shooter or the target do not count. More than two trees' worth of foliage blocks the line completely.
- Two walls that touch only at the corners can leave a gap for a diagonal shot.
- The line is the same in both directions: if you can hit an enemy, that enemy can hit you, given the range.

### Around the corner

A piece right behind a tall obstacle leans out one tile to the side. Without this it could neither see nor shoot past its own cover.

```
 enemy somewhere up there

 .  #  .      # = wall, rock or statue
 a  P  b      P = piece
```

`P` counts as also standing in `a` and `b`, unless an obstacle fills them. It can fire from there, and it can be hit there. The rules:

- The obstacle must be directly beside the piece (not diagonally) and on the side facing the enemy.
- It works for the shooter and the target alike.
- Accuracy and cover are still computed from the tiles where the pieces really stand, so the target keeps its −42.

When a shot is possible only because of this, the tooltip says **Around the corner**.

An example. The black bishop `B` and the white queen `Q` are on the same diagonal, but the corner of the wall is in the way:

```
 Q R . . . . . .      R = rock   # = wall   : = hole in the wall
 a # # # # # # .
 . : . . . . . .
 . : . . . . . .
 . . . . . . . .
 . . . . . . . .
 . . . . . . : .
 . . . . . . . B
```

The rock is beside the queen on the bishop's side, so she leans out into `a`. From `a` the line runs through the hole in the left wall and across the room to the bishop: the shot is on. A precise shot has 98 − 42 (rock) + 20 (power line) = 76%.

To hide completely, stand where the side tiles are blocked too, or where they cannot be reached by fire.

## Chance to hit

For guns, start with the weapon's accuracy and add:

| Modifier | Value |
| --- | ---: |
| Distance beyond the penalty-free range | see the weapon table, per tile |
| Sniper rifle closer than 5 tiles | −9 per tile |
| Tree or bush on the way | −10 or −5 |
| Target behind half cover | −22 |
| Target behind full cover | −42 |
| Target in a bush, no other cover | −12 |
| Power line | +20 |
| Own king within 5 tiles | +10 |
| Leaping knight, overwatch fire only | −15 |
| Overwatch fire | ×0.75 of the result |

The result is kept between 3% and 97%. The sabre uses only its accuracy and the king's bonus.

## Cover

- Cover protects a piece only when it is directly beside it, on the side the shot comes from. A shot at an angle can be stopped by either of the two nearest sides; the better one counts.
- Several covers do not add up.
- Cover does not work against an adjacent enemy, including diagonally.
- Cover changes the critical chance: 5% behind cover, 25% in the open. A critical hit does ×1.5 damage. The amount of ordinary damage does not depend on cover.
- 60% of misses hit the cover itself and wear it down.

When a piece is selected, shields show its covered sides: yellow for half cover, blue for full.

## Weapons

| Weapon | Carried by | AP | Accuracy | Damage | No penalty up to | Penalty per tile | Max range | Charges | Vs obstacles |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Snap shot | Pawn | 14 | 64 | 18–28 | 7 | −3.5 | 18 | ∞ | 8 |
| Aimed shot | Pawn | 24 | 88 | 20–30 | 10 | −3 | 20 | ∞ | 8 |
| Burst | Pawn | 28 | 46 | 17–26 × 3 | 5 | −4.5 | 14 | ∞ | 8 |
| Grenade, radius 1.5 | Pawn, Queen | 18 | 90 | 26–38 | 5 | −6 | 9 | 1 (queen 2) | 60 |
| Minigun | Rook | 22 | 50 | 14–21 × 5 | 6 | −3.5 | 16 | ∞ | 14 |
| Rocket, radius 2 | Rook | 32 | 88 | 42–60 | 9 | −3 | 20 | 2 | 130 |
| Quick shot | Bishop | 24 | 70 | 30–42 | 13 | −2.5 | 20 | ∞ | 20 |
| Precise shot | Bishop | 38 | 98 | 36–52 | 17 | −2 | 25 | ∞ | 20 |
| Shotgun | Knight | 18 | 92 | 30–46 | 3 | −9 | 9 | ∞ | 25 |
| Sabre | Knight, Queen | 14 | 90 | 34–48 | — | — | adjacent | ∞ | — |
| Plasma | Queen | 18 | 76 | 28–40 | 9 | −3 | 20 | ∞ | 30 |
| Plasma volley | Queen | 34 | 56 | 26–36 × 3 | 7 | −4 | 16 | ∞ | 30 |
| Pistol | King | 13 | 70 | 15–23 | 5 | −5 | 12 | ∞ | 5 |

Armour is subtracted from every hit, but a hit always does at least 1. The sabre ignores armour.

### Grenades and rockets

- Accuracy depends only on the distance and stays between 20% and 95%. A miss lands up to two tiles off along each axis.
- A grenade flies over obstacles. A rocket needs a line of fire.
- Damage falls by up to 45% towards the edge of the blast, and to 40% of that behind a tall obstacle.
- Blasts hurt everyone, your own pieces included.
- A fuel barrel explodes with radius 1.5 and 28–42 damage.

## Overwatch

- Costs as much AP as the piece's first weapon, paid at once. It fires with that weapon.
- Fires once at the first enemy that moves in sight, then switches off. It holds fire if the chance is below 20%.
- Stays on through later turns until it fires or the piece acts.

## Medkits

Each bishop has two. One restores up to 35 HP for 18 AP to the bishop or an adjacent ally, diagonals included.

## Vision

- Everything one piece sees, the whole side sees. A sniper can fire at a target spotted by somebody else.
- A piece that fires is visible to the enemy until the end of the enemy's next turn, even in the fog.
- An enemy that slips out of sight leaves a mark with a question mark where it was last seen.

## From chess

- **Power line.** +20 accuracy strictly along ranks and files for the rook, along diagonals for the bishop, along both for the queen.
- **Promotion.** A pawn that reaches the last row becomes a queen with full health and keeps its remaining AP.
- **Castling.** Once per game the king swaps places with his own rook at any distance for 20 AP, unless he is in check.
- **Check.** An enemy you can see has the king within range and in the line of fire.
- **King.** He loses at most 40 HP per turn, so one turn is never enough to kill a healthy king. When he dies, the game ends.
