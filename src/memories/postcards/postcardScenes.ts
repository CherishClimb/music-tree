// The twelve scenes: original watercolour backgrounds without any tree,
// character, frame or text (made by scripts/postcard-scenes). The captured
// tree is always drawn live over them.
import autumn from './scenes/autumn.webp'
import autumnThumb from './scenes/autumn-thumb.webp'
import christmas from './scenes/christmas.webp'
import christmasThumb from './scenes/christmas-thumb.webp'
import garden from './scenes/garden.webp'
import gardenThumb from './scenes/garden-thumb.webp'
import ice from './scenes/ice.webp'
import iceThumb from './scenes/ice-thumb.webp'
import night from './scenes/night.webp'
import nightThumb from './scenes/night-thumb.webp'
import spring from './scenes/spring.webp'
import springThumb from './scenes/spring-thumb.webp'
import summer from './scenes/summer.webp'
import summerThumb from './scenes/summer-thumb.webp'
import winter from './scenes/winter.webp'
import winterThumb from './scenes/winter-thumb.webp'
import lavender from './scenes/lavender.webp'
import lavenderThumb from './scenes/lavender-thumb.webp'
import enchanted from './scenes/enchanted.webp'
import enchantedThumb from './scenes/enchanted-thumb.webp'
import sunset from './scenes/sunset.webp'
import sunsetThumb from './scenes/sunset-thumb.webp'
import celestial from './scenes/celestial.webp'
import celestialThumb from './scenes/celestial-thumb.webp'
import type { SceneId } from './postcardDesign'

export const SCENE_IMAGES: Record<SceneId, { full: string; thumb: string }> = {
  spring: { full: spring, thumb: springThumb },
  summer: { full: summer, thumb: summerThumb },
  autumn: { full: autumn, thumb: autumnThumb },
  winter: { full: winter, thumb: winterThumb },
  night: { full: night, thumb: nightThumb },
  christmas: { full: christmas, thumb: christmasThumb },
  ice: { full: ice, thumb: iceThumb },
  garden: { full: garden, thumb: gardenThumb },
  lavender: { full: lavender, thumb: lavenderThumb },
  enchanted: { full: enchanted, thumb: enchantedThumb },
  sunset: { full: sunset, thumb: sunsetThumb },
  celestial: { full: celestial, thumb: celestialThumb },
}
