// Both first creation and source-preserving edits route the complete declaration
// to the Rust inspector for its schema. These numbers only select that inspector.
export const SCENE_PHYSICS2D_FEATURE_VERSIONS = Object.freeze({
  collisionResponse: 2, characterMotion: 3, oneWay: 4, horizontal: 5, vertical: 6,
});

const optionalFields = ['collisionResponse', 'characterMotion', 'oneWay', 'platformMotion'];

export function physics2DOptionalFields(input) {
  return input !== null && typeof input === 'object'
    ? optionalFields.filter(field => Object.hasOwn(input, field)) : [];
}

// Only call with detached body data. Existing documents keep their version
// even if the last body requiring that version is removed.
export function minimumScenePhysics2DVersion(bodies) {
  const versions = SCENE_PHYSICS2D_FEATURE_VERSIONS;
  let required = 1;
  for (const body of bodies) {
    if (Object.hasOwn(body, 'platformMotion')) {
      if (body.platformMotion?.kind === 'vertical') return versions.vertical;
      required = Math.max(required, versions.horizontal);
    }
    for (const field of ['collisionResponse', 'characterMotion', 'oneWay']) {
      if (Object.hasOwn(body, field)) required = Math.max(required, versions[field]);
    }
  }
  return required;
}
