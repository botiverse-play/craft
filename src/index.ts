// Top-level barrel for `@holtjs/craft` (smooth 2:1 isometric HD 3D & Three.js bakers, procedural pixel art, analytical 3D->2D rig baker, autotiles, atlas & inspector).
export * from './hd3d.ts';
export * from './three.ts';
export * from './pixel.ts';
export {
  RIG_BODY_KEYS,
  RIG_BODY_EYE_STYLES,
  RIG_BODY_TAIL_STYLES,
  RIG_BODY_ATTACH_BONES,
  RIG_BODIES,
  rigBodyKeyFromIndex,
  RIG_BONE_NAMES,
  RIG_SOCKET_NAMES,
  RIG_COSMETIC_SLOTS,
  RIG_EYE_MODES,
  RIG_EASE_MODES,
  RIG_MODEL_SCALE,
  RIG_CELL_SIZE,
  RIG_CAMERA_ELEV_DEG,
  RIG_CAMERA_GROUND_Y,
  RIG_DUO_VIEW,
  RIG_COS_E,
  RIG_SIN_E,
  RIG_LIMITS,
  RIG_PRIMITIVE_SHAPES,
  RIG_BODY_CATEGORIES,
  RIG_DECOR_GROUPS,
  BUILTIN_ANIM_FRAMES,
  DEFAULT_RIG_COLORS,
  PIXEL_FANTASY_PRESETS,
  quatIdentity,
  quatMul,
  quatFromEuler,
  quatFromAxisAngle,
  quatFromUnitVectors,
  mat4Compose,
  mat4Mul,
  mat4Invert,
  mat4TransformPoint,
  mat4TransformDir,
  createRigState,
  updateRigMatrices,
  reachArm,
  getBodySockets,
  projectWorldPoint2D,
  projectSocket2D,
  projectAllSockets2D,
  evaluateBuiltinPose,
  evaluateRigClip,
  rigClipFrameCount,
  validateRigCosmetic,
  validateRigClip,
  validateRigPrimitiveList,
  validateRigPixelSprite,
  validateRigCustomBody,
  compileCustomBodySpec,
  validateRigDecorProp,
  renderRigPose,
  renderRigClipStrip,
  renderBodyAnimStrip,
  renderCosmeticSprite,
  compositeSpriteRgba,
  renderDecorPropSprite,
  renderDecorPropSheet,
  renderBodyRestPreview,
  bakeDirectionalCharacterSheet,
  type Vec3,
  type MutVec3,
  type Quat,
  type Mat4,
  type RigBodyKey,
  type RigBodySpec,
  type RigBodyEyeStyle,
  type RigBodyTailStyle,
  type RigBodyAttachBone,
  type RigBodyAttachment,
  type RigBodyCustomColors,
  type RigBoneName,
  type RigSocketName,
  type RigCosmeticSlot,
  type RigEyeMode,
  type RigEaseMode,
  type RigBoneTransform,
  type RigPoseState,
  type SocketDefinition,
  type ProjectedPoint2D,
  type ProjectedSocket2D,
  type RigPrimitiveShape,
  type RigPrimitiveSpec,
  type RigPixelSpriteSpec,
  type RigCosmeticSpec,
  type RigPropInstance,
  type RigBonePoseOverride,
  type RigKeyframe,
  type RigClip,
  type RigBodyCategory,
  type RigCustomBodyDefaultColors,
  type RigCustomBodySpec,
  type RigDecorGroup,
  type RigDecorPropSpec,
  type RigLookColors,
  type RenderedRigCell,
  type CompiledRigStrip,
  type DirectionalSheetRowSpec,
  type BakeCharacterSheetOptions,
  type CharacterFrameMeta,
  type BakedCharacterSheet,
} from './rig3d.ts';
export * from './tilemap.ts';
export * from './atlas.ts';
export * from './inspect.ts';
export * from './ai3d.ts';
export * from './portrait25d.ts';
export * from './wash.ts';
export * from './cli.ts';

import * as Hd3dNs from './hd3d.ts';
import * as ThreeNs from './three.ts';
import * as PixelNs from './pixel.ts';
import * as Rig3dNs from './rig3d.ts';
import * as TilemapNs from './tilemap.ts';
import * as AtlasNs from './atlas.ts';
import * as InspectNs from './inspect.ts';
import * as Ai3dNs from './ai3d.ts';
import * as Portrait25dNs from './portrait25d.ts';
import * as WashNs from './wash.ts';
import * as CliNs from './cli.ts';

export const Craft = {
  ...Hd3dNs,
  ...ThreeNs,
  ...Rig3dNs,
  ...PixelNs,
  ...TilemapNs,
  ...AtlasNs,
  ...InspectNs,
  ...Ai3dNs,
  ...Portrait25dNs,
  ...WashNs,
  ...CliNs,
};

export default Craft;
