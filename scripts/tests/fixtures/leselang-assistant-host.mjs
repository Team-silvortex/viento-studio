// A synthetic driver owned by the authenticated server process, outside the
// editor. The test has no provider, key retrieval, or outgoing connection.
import { attachDesktopAssistant } from '../../doc-site-server.mjs';
import { complete, observe, replace } from '../helpers/leselang-property-fixture.mjs';

let count = 0;
attachDesktopAssistant({
  modelLabel: 'Fixture · Desktop',
  maxRequests: 4,
  requestModel({ messages }) {
    count++;
    const { goal, quote } = JSON.parse(messages[1].content);
    const answer = text => complete('fn main() = studio.assistant.reply(text: "' + text + '")');
    if (count === 1 && goal === 'Think' && !quote) return answer('The last ferry');
    if (count === 2 && goal === 'Name' && quote?.goal === 'Think' && quote?.text === 'The last ferry') return answer('Lantern');
    if (count === 3 && goal === 'Read' && !quote && messages.length === 2) return complete(observe);
    if (count === 4 && goal === 'Read' && JSON.parse(messages[2].content).savedField.value === '100') return complete(replace);
    throw Error('Unexpected request in the synthetic desktop adapter.');
  },
});
