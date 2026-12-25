import "server-only";
import { z } from "zod";
import { getServerEnvironment } from "@/schemas/env";
import { ProviderError } from "../errors";
import { providerRequest } from "../http";
export async function twelveDataGet(path:string,params:Record<string,string|number>,operation:string){
 const env=getServerEnvironment(); if(!env.TWELVE_DATA_API_KEY) throw new ProviderError("twelvedata","NOT_CONFIGURED","Twelve Data non configurato.",false,503);
 const url=new URL(path,env.TWELVE_DATA_BASE_URL); Object.entries(params).forEach(([k,v])=>url.searchParams.set(k,String(v)));
 const raw=await providerRequest({provider:"twelvedata",operation,url,headers:{Authorization:`apikey ${env.TWELVE_DATA_API_KEY}`},schema:z.unknown(),timeoutMs:12000,retries:1});
 if(raw&&typeof raw==="object"&&"status" in raw&&(raw as {status?:unknown}).status==="error") throw new ProviderError("twelvedata","UPSTREAM_UNAVAILABLE","Twelve Data ha rifiutato la richiesta.",true,502);
 return raw;
}
