// Contrat HTTP à exécuter après implémentation, sur Preview locale et fixtures
// synthétiques. Affecter le même rôle comptable à A et B, avec des périmètres
// mutuellement exclusifs. Garder les sessions hors des fichiers et des logs.
import assert from 'node:assert/strict';
import { test } from 'node:test';

test('Finance : liste et détail autorisés dans son agence seulement', async () => {
  assert.equal(process.env.FINANCE_DB_TARGET, 'test', 'Cible de test explicite requise');
  const env = name => {
    const value = process.env[name];
    assert.ok(value, `Variable de test requise : ${name}`);
    return value;
  };
  const origin = new URL(env('FINANCE_TEST_ORIGIN'));
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname));
  assert.equal(origin.protocol, 'http:');
  const a = { agencyId: env('FINANCE_TEST_AGENCY_A'), vehicleId: env('FINANCE_TEST_VEHICLE_A'), cookie: env('FINANCE_TEST_SESSION_A') };
  const b = { agencyId: env('FINANCE_TEST_AGENCY_B'), vehicleId: env('FINANCE_TEST_VEHICLE_B'), cookie: env('FINANCE_TEST_SESSION_B') };
  assert.ok(a.agencyId !== b.agencyId && a.vehicleId !== b.vehicleId && a.cookie !== b.cookie);
  const period = { from: env('FINANCE_TEST_FROM'), through: env('FINANCE_TEST_THROUGH') };
  function request(path, user, params) {
    return fetch(new URL(path, origin), {
      method: 'POST', redirect: 'error',
      headers: { 'Content-Type': 'application/json', ...(user?.cookie && { Cookie: user.cookie }), Origin: origin.origin },
      body: JSON.stringify({ period, ...params }),
      signal: AbortSignal.timeout(5_000),
    });
  }

  const agent = { cookie: env('FINANCE_TEST_SESSION_AGENT') };
  const unassigned = { cookie: env('FINANCE_TEST_SESSION_NO_AGENCY') };
  const summaryRoute = '/api/finance/summary';
  for (const [user, denied] of [[null, 401], [agent, 403], [unassigned, 403]]) {
    for (const [route, body] of [
      ['/api/finance/vehicles/search', { agencyId: a.agencyId }],
      ['/api/finance/vehicles/detail', { agencyId: a.agencyId, vehicleId: a.vehicleId }],
      [summaryRoute, { agencyId: a.agencyId }],
      ['/api/finance/config', { action:'read', agencyId:a.agencyId }],
      ['/api/finance/goals', { action:'read', agencyId:a.agencyId, month:period.from.slice(0,7)+'-01' }],
      ['/api/finance/forecast', { agencyId:a.agencyId, days:30 }],
    ]) assert.equal((await request(route, user, body)).status, denied);
  }

  for (const [owner, other] of [[a, b], [b, a]]) {
    for (const [route, body] of [
      ['/api/finance/config', {action:'read',agencyId:other.agencyId}],
      ['/api/finance/goals', {action:'read',agencyId:other.agencyId,month:period.from.slice(0,7)+'-01'}],
      ['/api/finance/forecast', {agencyId:other.agencyId,days:30}],
    ]) assert.equal((await request(route,owner,body)).status,403);
    const listRoute = '/api/finance/vehicles/search';
    const detailRoute = '/api/finance/vehicles/detail';
    const list = await request(listRoute, owner, { agencyId: owner.agencyId });
    assert.equal(list.status, 200);
    const rows = (await list.json()).items;
    assert.ok(rows.some(row => row.vehicleId === owner.vehicleId), 'Véhicule local présent');
    assert.ok(rows.every(row => row.agencyId === owner.agencyId && row.vehicleId !== other.vehicleId),
      'La liste ne contient aucun véhicule de l’autre agence');

    const selection = await request(summaryRoute, owner, { agencyId: owner.agencyId });
    assert.equal(selection.status, 200);
    const local = await selection.json();
    assert.ok(local.agencyId === owner.agencyId);
    const revenueKey = owner === a ? 'FINANCE_TEST_REVENUE_HT_A' : 'FINANCE_TEST_REVENUE_HT_B';
    assert.ok(typeof local.revenueHT === "number" && Math.abs(local.revenueHT - Number(env(revenueKey))) < 0.000001, 'Total HT de la fixture locale uniquement');
    assert.equal((await request(summaryRoute, owner, { agencyId: other.agencyId })).status, 403);

    const authorizedDetail = await request(detailRoute, owner, {
      agencyId: owner.agencyId, vehicleId: owner.vehicleId,
    });
    assert.equal(authorizedDetail.status, 200);
    assert.ok((await authorizedDetail.json()).vehicleId === owner.vehicleId);

    const forbiddenList = await request(listRoute, owner, { agencyId: other.agencyId });
    assert.equal(forbiddenList.status, 403);
    for (const agencyId of [owner.agencyId, other.agencyId]) {
      const foreignDetail = await request(detailRoute, owner, { agencyId, vehicleId: other.vehicleId });
      const unknownDetail = await request(detailRoute, owner, { agencyId, vehicleId: 'DEMO-NOT-FOUND' });
      assert.equal(foreignDetail.status, 404);
      assert.equal(unknownDetail.status, 404);
      assert.ok((await foreignDetail.text()) === (await unknownDetail.text()),
        'Le détail distant et le détail absent renvoient le même corps');
    }
  }

});

test('Finance : écritures Objectifs bornées au rôle et à l’agence', {
  skip: process.env.FINANCE_TEST_GOALS !== '1' && 'Écriture de fixture non activée.',
}, async () => {
  assert.equal(process.env.FINANCE_DB_TARGET, 'test');
  const origin = new URL(process.env.FINANCE_TEST_ORIGIN);
  assert.ok(['localhost','127.0.0.1','[::1]'].includes(origin.hostname));
  assert.equal(origin.protocol,'http:');
  const a=process.env.FINANCE_TEST_AGENCY_A, b=process.env.FINANCE_TEST_AGENCY_B;
  const admin=process.env.FINANCE_TEST_SESSION_ADMIN_A;
  const reader=process.env.FINANCE_TEST_SESSION_A;
  const agent=process.env.FINANCE_TEST_SESSION_AGENT;
  const unassigned=process.env.FINANCE_TEST_SESSION_NO_AGENCY;
  assert.ok(a && b && a!==b && admin && reader && agent && unassigned);
  const month=process.env.FINANCE_TEST_FROM.slice(0,7)+'-01';
  const write=(agencyId,cookie)=>fetch(new URL('/api/finance/goals',origin),{
    method:'POST',redirect:'error',headers:{'Content-Type':'application/json',Origin:origin.origin,...(cookie&&{Cookie:cookie})},
    body:JSON.stringify({action:'save',agencyId,month,revenueHT:'12001',utilizationPct:'61'}),signal:AbortSignal.timeout(5000),
  });
  for(const [cookie,status] of [[null,401],[reader,403],[agent,403],[unassigned,403]]) {
    assert.equal((await write(a,cookie)).status,status);
  }
  assert.equal((await write(b,admin)).status,403);
  const saved=await write(a,admin);
  assert.equal(saved.status,201);
  const data=await saved.json();
  assert.ok(Number.isInteger(data.version));
});
