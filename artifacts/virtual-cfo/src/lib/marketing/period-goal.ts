/** A historical total is valid only for the exact user, store, period and version. */
export function goalScopeKey(scope:{userId:string|null;storeId:string;from:string;to:string;versionId:string}):string {
 return JSON.stringify([scope.userId,scope.storeId,scope.from,scope.to,scope.versionId]);
}
export function scopedGoalValue(goal:{scope:string;value:number|null}|null,scope:string):number|null {
 return goal?.scope===scope?goal.value:null;
}
