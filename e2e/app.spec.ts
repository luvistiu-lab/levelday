/// <reference lib="dom" />
import { expect, test, type Page } from '@playwright/test';

interface SeedOptions {
  settings?: Record<string, unknown> | null;
  milestones?: Array<Record<string, unknown>>;
  sprints?: Array<Record<string, unknown>>;
  actions?: Array<Record<string, unknown>>;
}

function baseEntity(id: string, extra: Record<string, unknown>) {
  const now = Date.now();
  return { id, createdAt: now, updatedAt: now, deletedAt: null, ...extra };
}

function goalFields(title: string, extra: Record<string, unknown> = {}) {
  return { title, description: '', notes: '', links: [], reviews: [], dueDate: null, ...extra };
}

function defaultSettings(overrides: Record<string, unknown> = {}) {
  return baseEntity('app', {
    theme: 'light',
    llmPresets: [],
    activePresetId: null,
    search: { provider: 'tavily', apiKey: '', maxResults: 5 },
    corsProxy: '',
    flow: {
      focusMinutes: 25,
      breakMinutes: 5,
      noiseType: 'white',
      noiseVolume: 0.4,
      soundEnabled: false,
      notificationsEnabled: false,
    },
    profile: { totalExp: 0, streak: { current: 0, best: 0, lastActiveDate: null } },
    interruptionPhrases: [],
    ...overrides,
  });
}

/** Seeds IndexedDB directly through the already-initialised Dexie schema, then reloads. */
async function seed(page: Page, options: SeedOptions) {
  await page.goto('/#/');
  await page.waitForLoadState('networkidle');
  await page.evaluate(async (opts) => {
    const openDb = () =>
      new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('levelday');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const database = await openDb();
    const rowsByStore: Record<string, Array<Record<string, unknown>>> = {
      settings: opts.settings ? [opts.settings] : [],
      milestones: opts.milestones ?? [],
      sprints: opts.sprints ?? [],
      actions: opts.actions ?? [],
    };
    for (const [store, rows] of Object.entries(rowsByStore)) {
      if (rows.length === 0) continue;
      if (!database.objectStoreNames.contains(store)) continue;
      await new Promise<void>((resolve, reject) => {
        const tx = database.transaction(store, 'readwrite');
        const objectStore = tx.objectStore(store);
        for (const row of rows) objectStore.put(row);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }
    database.close();
  }, options);
  await page.reload();
  await page.waitForLoadState('networkidle');
}

async function countRows(page: Page, store: string): Promise<number> {
  return page.evaluate(async (storeName) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('levelday');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const total = await new Promise<number>((resolve, reject) => {
      const tx = database.transaction(storeName, 'readonly');
      const request = tx.objectStore(storeName).count();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    database.close();
    return total;
  }, store);
}

test('核心路径：新建里程碑 → 冲刺 → 行动', async ({ page }) => {
  await page.goto('/#/goals');
  await page.getByRole('button', { name: '新建里程碑' }).first().click();
  const milestoneDialog = page.getByRole('dialog');
  await milestoneDialog.getByPlaceholder('例如：考研上岸').fill('考研上岸');
  await milestoneDialog.getByRole('button', { name: '创建' }).click();
  await expect(page.getByRole('heading', { name: '考研上岸' })).toBeVisible();

  await page.getByRole('link', { name: /考研上岸/ }).click();
  await expect(page.getByRole('heading', { name: '考研上岸' })).toBeVisible();

  await page.getByRole('button', { name: '新建冲刺' }).first().click();
  const sprintDialog = page.getByRole('dialog');
  await sprintDialog.getByPlaceholder('例如：第一轮复习').fill('第一轮复习');
  await sprintDialog.getByRole('button', { name: '创建' }).click();
  await expect(page.getByText('第一轮复习')).toBeVisible();

  await page.getByRole('button', { name: '添加行动' }).first().click();
  const actionDialog = page.getByRole('dialog');
  await actionDialog.getByPlaceholder('例如：背诵 50 个单词').fill('背单词 50 个');
  await actionDialog.getByRole('button', { name: '添加', exact: true }).click();
  await expect(page.getByText('背单词 50 个')).toBeVisible();

  expect(await countRows(page, 'milestones')).toBe(1);
  expect(await countRows(page, 'sprints')).toBe(1);
  expect(await countRows(page, 'actions')).toBe(1);
});

test('心流模式：开始专注后放弃并记录中断原因', async ({ page }) => {
  await seed(page, {
    settings: defaultSettings(),
    actions: [
      baseEntity('a1', {
        ...goalFields('读一章书'),
        sprintId: null,
        attributeId: null,
        status: 'todo',
        priority: 'medium',
        estimatedMinutes: 25,
        plannedDate: null,
        isFocus: true,
        completedAt: null,
        awardedExp: 0,
        awardedAttributeId: null,
        focusSeconds: 0,
      }),
    ],
  });

  await page.goto('/#/flow');
  await page.locator('select').first().selectOption('a1');
  await page.getByRole('button', { name: /开始/ }).click();
  await page.getByRole('button', { name: '放弃' }).click();
  await page.getByRole('button', { name: '手机消息' }).click();
  await page.getByRole('button', { name: '确认放弃' }).click();

  await expect(page.getByText(/已记录中断/)).toBeVisible({ timeout: 10_000 });
  expect(await countRows(page, 'focusSessions')).toBe(1);
});

test('导师（Mock SSE）：提案卡片确认后写入数据库', async ({ page }) => {
  await seed(page, {
    settings: defaultSettings({
      llmPresets: [
        {
          id: 'preset-mock',
          name: 'Mock',
          protocol: 'openai',
          baseUrl: 'http://mock.local/v1',
          apiKey: 'test-key',
          model: 'mock-model',
        },
      ],
      activePresetId: 'preset-mock',
    }),
  });

  let step = 0;
  await page.route('**/v1/chat/completions', async (route) => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({
        status: 204,
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-headers': '*',
          'access-control-allow-methods': 'POST, OPTIONS',
        },
      });
      return;
    }
    step += 1;
    const headers = { 'content-type': 'text/event-stream', 'access-control-allow-origin': '*' };
    if (step === 1) {
      const chunk = {
        choices: [
          {
            delta: {
              tool_calls: [
                {
                  index: 0,
                  id: 'call_1',
                  type: 'function',
                  function: { name: 'propose_create_action', arguments: JSON.stringify({ title: '背诵单词', priority: 'high' }) },
                },
              ],
            },
          },
        ],
      };
      await route.fulfill({ status: 200, headers, body: `data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n` });
      return;
    }
    const textChunk = { choices: [{ delta: { content: '已为你生成一条行动提案，请确认。' } }] };
    await route.fulfill({ status: 200, headers, body: `data: ${JSON.stringify(textChunk)}\n\ndata: [DONE]\n\n` });
  });

  await page.goto('/#/coach');
  await page.getByPlaceholder('例如：帮我准备下个月的期末考试').fill('帮我安排今天的复习');
  await page.getByRole('button', { name: '发送' }).click();

  await expect(page.getByText('新建行动：背诵单词')).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: '应用选中提案' }).click();
  await expect(page.getByText(/已写入 1 条提案/)).toBeVisible();
  expect(await countRows(page, 'actions')).toBe(1);
});

test('快照：导出后可再导入恢复', async ({ page }) => {
  await seed(page, {
    settings: defaultSettings(),
    milestones: [baseEntity('m1', { ...goalFields('毕业论文'), color: '#6d5dfc' })],
  });

  await page.goto('/#/settings');
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出快照' }).click();
  const download = await downloadPromise;
  const path = await download.path();
  expect(path).toBeTruthy();

  const fileChooserPromise = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: '导入（全量覆盖）' }).click();
  const chooser = await fileChooserPromise;
  await chooser.setFiles(path as string);

  await expect(page.getByText(/导入完成（全量覆盖）/)).toBeVisible({ timeout: 15_000 });
  expect(await countRows(page, 'milestones')).toBe(1);
});
