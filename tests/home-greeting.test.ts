import {test} from 'node:test';
import assert from 'node:assert/strict';
import {homeGreeting} from '../client/home-greeting';
test('home greeting follows local time boundaries and signed-in user',()=>{
 for(const [hour,expected] of [[0,'Good morning'],[11,'Good morning'],[12,'Good afternoon'],[16,'Good afternoon'],[17,'Good evening'],[23,'Good evening']] as const)
  assert.equal(homeGreeting('Alex',new Date(2026,0,1,hour)),`${expected}, Alex.`);
 assert.equal(homeGreeting('  ',new Date(2026,0,1,12)),'Good afternoon.');
 assert.equal(homeGreeting(' Other ',new Date(2026,0,1,12)),'Good afternoon, Other.');
});
