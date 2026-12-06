// Injected into the app page for capture only (nothing is written to the repo).
window.__R = {
  css(id, text) { let st = document.getElementById(id); if (!st) { st = document.createElement('style'); st.id = id; document.head.appendChild(st); } st.textContent = text; },
  // show only these elements (and their subtrees); everything else invisible. bg=true also clears page backgrounds
  only(sels, bg) {
    const all = sels.concat(sels.map((s) => s + ' *'));
    this.css('r-clean', 'body *{visibility:hidden!important} ' + all.join(',') + '{visibility:visible!important}'
      + (bg ? ' html,body{background:transparent!important}' : '')
      + ' .rd-pop{font-size:34px!important;-webkit-text-stroke-width:6px!important} .rd-pop.mine{font-size:40px!important} .rd-pop.crit{font-size:76px!important;-webkit-text-stroke-width:11px!important} .rd-pop.party{font-size:24px!important;opacity:1!important}');
  },
  // drive one camera every frame, after the app's own camera code
  camOn(scene, cam, p, t, fov) {
    if (this._obs) this._obs.scene.onBeforeRenderObservable.remove(this._obs.o);
    if (scene.activeCamera !== cam) scene.activeCamera = cam;
    const o = scene.onBeforeRenderObservable.add(() => { if (fov) cam.fov = fov; cam.position.set(p[0], p[1], p[2]); cam.setTarget(new BABYLON.Vector3(t[0], t[1], t[2])); });
    this._obs = { scene, o };
  },
  // world bounding box of a node's visible meshes
  box(roots, skip) {
    let mn = new BABYLON.Vector3(1e9, 1e9, 1e9), mx = mn.scale(-1);
    roots.forEach((r) => r.getChildMeshes(false).forEach((m) => {
      if (!m.isEnabled() || !m.isVisible || !m.getTotalVertices() || (skip && skip.test(m.name))) return;
      m.computeWorldMatrix(true); const b = m.getBoundingInfo().boundingBox; mn = BABYLON.Vector3.Minimize(mn, b.minimumWorld); mx = BABYLON.Vector3.Maximize(mx, b.maximumWorld);
    }));
    return { c: mn.add(mx).scale(0.5), size: mx.subtract(mn).length() };
  },
  // cutout: only meshes under roots (minus `skip` names), transparent clear, no fog / post / glow. Can be called again for another root.
  cut(scene, roots, skip) {
    const st = scene.__cut || (scene.__cut = { orig: new Map(), keep: new Set() });
    scene.meshes.forEach((m) => { if (!st.orig.has(m)) st.orig.set(m, [m.isEnabled(false), m.isVisible]); });
    st.keep = new Set(); roots.forEach((r) => r.getChildMeshes(false).forEach((m) => { if (!(skip && skip.test(m.name))) st.keep.add(m); }));
    st.keep.forEach((m) => { const o = st.orig.get(m); if (o) { m.setEnabled(o[0]); m.isVisible = o[1]; } });
    const hide = () => scene.meshes.forEach((m) => { if (!st.keep.has(m) && m.isEnabled(false)) { m.isVisible = false; m.setEnabled(false); } });
    hide(); if (!st.obs) st.obs = scene.onBeforeRenderObservable.add(hide);   // effects spawned later stay hidden too
    scene.particleSystems.forEach((p) => p.stop());
    scene.clearColor = new BABYLON.Color4(0, 0, 0, 0); scene.autoClear = true;
    scene.fogEnabled = false; scene.postProcessesEnabled = false;
    (scene.effectLayers || []).forEach((l) => { l.isEnabled = false; });
    const M = scene.postProcessRenderPipelineManager; M.supportedPipelines.forEach((p) => { try { M.detachCamerasFromRenderPipeline(p.name, scene.cameras); } catch (e) { /* */ } });
    return st.keep.size;
  },
  // screen rectangle (CSS px) of the kept meshes
  rect(scene, roots, skip) {
    const eng = scene.getEngine(), cam = scene.activeCamera, w = eng.getRenderWidth(), h = eng.getRenderHeight(), cv = eng.getRenderingCanvas(), k = cv.clientWidth / w;
    const vp = cam.viewport.toGlobal(w, h), M = scene.getTransformMatrix(); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    roots.forEach((r) => r.getChildMeshes(false).forEach((m) => {
      if (!m.isEnabled() || !m.isVisible || !m.getTotalVertices() || (skip && skip.test(m.name))) return;
      m.computeWorldMatrix(true); m.getBoundingInfo().boundingBox.vectorsWorld.forEach((v) => {
        const p = BABYLON.Vector3.Project(v, BABYLON.Matrix.Identity(), M, vp); x0 = Math.min(x0, p.x * k); x1 = Math.max(x1, p.x * k); y0 = Math.min(y0, p.y * k); y1 = Math.max(y1, p.y * k);
      });
    }));
    const r = cv.getBoundingClientRect();
    return { x0: x0 + r.left, y0: y0 + r.top, x1: x1 + r.left, y1: y1 + r.top };
  }
};
true;
