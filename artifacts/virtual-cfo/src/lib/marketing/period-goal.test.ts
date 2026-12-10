import test from 'node:test';
import assert from 'node:assert/strict';
import {goalScopeKey,scopedGoalValue} from './period-goal.ts';

test('a period goal is usable only for its exact reporting scope',()=>{
 const scope={userId:'user-a',storeId:'store-a',from:'2026-11-01',to:'2026-11-05',versionId:''};
 const key=goalScopeKey(scope),goal={scope:key,value:5000};
 assert.equal(scopedGoalValue(goal,goalScopeKey({...scope})),5000);
 for(const changed of [{to:'2026-11-10'},{from:'2026-11-02'},{storeId:'store-b'},{userId:'user-b'},{userId:null},{versionId:'new-version'}])
  assert.equal(scopedGoalValue(goal,goalScopeKey({...scope,...changed})),null);
 assert.equal(scopedGoalValue(null,key),null);
});
