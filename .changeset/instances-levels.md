---
"@ineka/three": minor
---

Copies can be simpler far away, and are left out when the camera does not see them: `defineInstances` takes `levels` and `cull`. In `render`, `three.withCopies` draws a mirror or a shadow map with all the copies, and with simpler levels than the scene.

For temporal effects, `before: true` gives the shader the matrix and the attributes that each copy had in the last frame, and `three.getMatrixBefore` gives the last `matrixWorld` of an object.
