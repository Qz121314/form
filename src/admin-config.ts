import type {EntryOption,FunnelConfig} from './funnel-model';

function orderedEntries(base:EntryOption[],draft:EntryOption[]):EntryOption[]{
 const byId=new Map(base.map(item=>[item.id,item]));
 const ordered=draft.flatMap(item=>{const found=byId.get(item.id);if(!found)return [];byId.delete(item.id);return [found];});
 return [...ordered,...byId.values()];
}

export function landingConfig(base:FunnelConfig,draft:FunnelConfig):FunnelConfig{
 const byId=new Map(draft.entryOptions.map(item=>[item.id,item]));
 return {...base,entryTitle:draft.entryTitle,entryDescription:draft.entryDescription,entryImage:draft.entryImage,
  entryOptions:orderedEntries(base.entryOptions,draft.entryOptions).map(item=>{const edited=byId.get(item.id);return edited?{...item,imageUrl:edited.imageUrl,visible:edited.visible}:item;})};
}

export function servicesConfig(base:FunnelConfig,draft:FunnelConfig):FunnelConfig{
 const original=new Map(base.entryOptions.map(item=>[item.id,item]));
 const edited=new Map(draft.entryOptions.map(item=>[item.id,item]));
 const kept=base.entryOptions.flatMap(item=>{const updated=edited.get(item.id);return updated?[{...updated,imageUrl:item.imageUrl,visible:item.visible}]:[];});
 const added=draft.entryOptions.filter(item=>!original.has(item.id)).map(item=>({...item,imageUrl:'',visible:false}));
 const known=new Set(base.funnels.map(item=>item.id));
 const referenced=new Set(draft.entryOptions.map(item=>item.funnelId));
 const newFunnels=draft.funnels.filter(item=>!known.has(item.id)&&referenced.has(item.id)).map(item=>({...item,name:'New question funnel',steps:[]}));
 return {...base,entryOptions:[...kept,...added],funnels:[...base.funnels,...newFunnels]};
}

export function questionnaireConfig(base:FunnelConfig,draft:FunnelConfig,id:string):FunnelConfig{
 const edited=draft.funnels.find(item=>item.id===id);if(!edited)return base;
 const exists=base.funnels.some(item=>item.id===id);
 return {...base,funnels:exists?base.funnels.map(item=>item.id===id?edited:item):[...base.funnels,edited]};
}

export function syncLandingDraft(saved:FunnelConfig,draft:FunnelConfig):FunnelConfig{
 const byId=new Map(draft.entryOptions.map(item=>[item.id,item]));
 return {...draft,entryOptions:orderedEntries(saved.entryOptions,draft.entryOptions).map(item=>{const previous=byId.get(item.id);return previous?{...item,imageUrl:previous.imageUrl,visible:previous.visible}:item;})};
}

export function applyLandingToServices(draft:FunnelConfig,saved:FunnelConfig):FunnelConfig{
 const byId=new Map(saved.entryOptions.map(item=>[item.id,item]));
 const items=draft.entryOptions.map(item=>{const published=byId.get(item.id);return published?{...item,imageUrl:published.imageUrl,visible:published.visible}:item;});
 return {...draft,entryOptions:orderedEntries(items,saved.entryOptions)};
}
