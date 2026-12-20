import * as pc from 'playcanvas';

/** All stars share one mesh: a single extra draw call, hidden in daylight. */
export function createStarField({ app, count = 420 }) {
  const positions = [], indices = [];
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < count; i++) {
    const azimuth = random() * Math.PI * 2, height = .08 + random() * .92, radius = 340;
    const flat = Math.sqrt(1 - height * height);
    const c = new pc.Vec3(Math.cos(azimuth) * flat, height, Math.sin(azimuth) * flat);
    const side = new pc.Vec3(-Math.sin(azimuth), 0, Math.cos(azimuth));
    const up = new pc.Vec3().cross(c, side).normalize();
    const size = .35 + random() * .55, base = positions.length / 3;
    for (const [a, b] of [[-1, 0], [0, -1], [1, 0], [0, 1]]) {
      positions.push(c.x * radius + (side.x * a + up.x * b) * size, c.y * radius + (side.y * a + up.y * b) * size, c.z * radius + (side.z * a + up.z * b) * size);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const mesh = new pc.Mesh(app.graphicsDevice);
  mesh.setPositions(positions);
  const normals = new Float32Array(positions.length);
  for (let i = 0; i < normals.length; i += 3) normals[i + 1] = 1;
  mesh.setNormals(normals);
  mesh.setIndices(indices);
  mesh.update();
  const material = new pc.StandardMaterial();
  material.name = 'NaijaCity_Stars';
  material.useLighting = false;
  material.useFog = false;
  material.diffuse = new pc.Color(0, 0, 0);
  material.emissive = new pc.Color(.86, .9, 1);
  material.blendType = pc.BLEND_ADDITIVEALPHA;
  material.depthWrite = false;
  material.cull = pc.CULLFACE_NONE;
  material.opacity = 0;
  material.update();
  const instance = new pc.MeshInstance(mesh, material);
  instance.cull = false;
  const entity = new pc.Entity('naija-city-star-field');
  entity.addComponent('render', { meshInstances: [instance], castShadows: false, receiveShadows: false });
  entity.enabled = false;
  app.root.addChild(entity);
  let shown = 0;
  return {
    update(factor, cameraPosition) {
      entity.setPosition(cameraPosition);
      entity.enabled = factor > .05;
      if (Math.abs(factor - shown) > .02) { shown = factor; material.opacity = factor; material.update(); }
    },
    getState: () => ({ count, visible: entity.enabled })
  };
}
