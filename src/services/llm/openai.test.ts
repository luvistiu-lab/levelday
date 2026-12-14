import { describe, expect, it } from 'vitest';
import { OpenAIParser } from './openai';

describe('OpenAIParser stream termination', () => {
  it('flushes assembled tool calls before emitting done on [DONE]', () => {
    const parser = new OpenAIParser();

    const first = parser.push(
      JSON.stringify({
        choices: [
          {
            delta: {
              tool_calls: [
                {
                  index: 0,
                  id: 'call_1',
                  type: 'function',
                  function: { name: 'propose_create_action', arguments: '{"title":"背诵单词"}' },
                },
              ],
            },
          },
        ],
      }),
    );
    expect(first).toEqual([]);

    const terminal = parser.push('[DONE]');
    expect(terminal.map((e) => e.type)).toEqual(['tool_call', 'done']);
    const call = terminal[0];
    if (call.type !== 'tool_call') throw new Error('expected tool_call');
    expect(call.toolCall).toMatchObject({ id: 'call_1', name: 'propose_create_action', arguments: { title: '背诵单词' } });

    // finish() must not re-emit the already flushed call.
    expect(parser.finish()).toEqual([]);
  });
});
