import {rpc} from '../bridge';
export function adminGet<T>(request:Request,path:string):Promise<T>{return rpc('admin/get',{path},request.signal);}
