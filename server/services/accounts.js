import {randomBytes, scrypt, timingSafeEqual} from "node:crypto";
import {promisify} from "node:util";
import {ApiError} from "./githubService.js";

const derive = promisify(scrypt);
const params = {N:32768,r:8,p:3,maxmem:64*1024*1024};
const dummySalt = randomBytes(16);
const dummyHash = "scrypt-v1:" + dummySalt.toString("hex") + ":" + randomBytes(64).toString("hex");
export async function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = await derive(password,salt,64,params);
  return "scrypt-v1:" + salt.toString("hex") + ":" + hash.toString("hex");
}
async function verify(password, encoded) {
  const m = /^scrypt-v1:([a-f0-9]{32}):([a-f0-9]{128})$/.exec(encoded || dummyHash);
  if (!m) throw new Error("Invalid password hash");
  const hash = await derive(password,Buffer.from(m[1],"hex"),64,params);
  return timingSafeEqual(hash,Buffer.from(m[2],"hex"));
}
function credentials(body, register) {
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = body?.password;
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (email.length > 254 || !/^[^\s@\x00-\x1f\x7f]+@[^\s@\x00-\x1f\x7f]+\.[^\s@\x00-\x1f\x7f]+$/.test(email))
    throw new ApiError(400,"Enter a valid email address.");
  if (typeof password !== "string" || Buffer.byteLength(password)>512 || [...password].length>128 || !password.length)
    throw new ApiError(400,"Enter a valid password of up to 128 characters.");
  if (register && ([...password].length<15 || name.length<1 || name.length>80 || /[\x00-\x1f\x7f]/.test(name)))
    throw new ApiError(400,"Enter a name (1–80 characters) and a password of at least 15 characters.");
  return {email,password,name};
}
const profile = user => ({id:String(user._id),name:user.name,email:user.email});
export function createAccountStore() {
  let User=null, AccountSession=null;
  const users=new Map(), sessions=new Map();
  function prune() {
    for (const [id,session] of sessions) if(session.expiresAt <= new Date()) sessions.delete(id);
  }
  return {
    async initialize() {
      if (!process.env.MONGODB_URI) return;
      User=(await import("../models/User.js")).default;
      AccountSession=(await import("../models/AccountSession.js")).default;
      await Promise.all([User.init(),AccountSession.init()]);
    },
    async register(body) {
      const {email,name,password}=credentials(body,true);
      const passwordHash=await hashPassword(password);
      try {
        if (User) return profile(await User.create({email,name,passwordHash}));
        if(users.has(email)) throw new ApiError(409,"Unable to register this account. Try signing in or use another email.");
        if(users.size>=1000) throw new ApiError(503,"Development account capacity reached.");
        const user={_id:randomBytes(12).toString("hex"),email,name,passwordHash};
        users.set(email,user);
        return profile(user);
      } catch(err) {
        if (err.code===11000) throw new ApiError(409,"Unable to register this account. Try signing in or use another email.");
        throw err;
      }
    },
    async login(body) {
      const {email,password}=credentials(body,false);
      const user=User ? await User.findOne({email}).select("+passwordHash").lean() : users.get(email);
      const valid=await verify(password,user?.passwordHash || dummyHash);
      if (!user || !valid) throw new ApiError(401,"Incorrect email or password.");
      return profile(user);
    },
    async saveSession(session,user) {
      const record={sessionId:session.id,accountId:user.id,expiresAt:session.expiresAt};
      if(AccountSession) await AccountSession.create(record);
      else { prune(); sessions.set(session.id,record); }
    },
    async resolve(session) {
      const record=AccountSession
        ? await AccountSession.findOne({sessionId:session.id,expiresAt:{$gt:new Date()}}).lean()
        : (prune(),sessions.get(session.id));
      if (!record) return null;
      const user=User ? await User.findById(record.accountId).lean()
        : [...users.values()].find(u=>u._id===record.accountId);
      return user ? profile(user) : null;
    },
    async revoke(session) {
      if(AccountSession) await AccountSession.deleteOne({sessionId:session.id});
      else sessions.delete(session.id);
    }
  };
}
export const accounts=createAccountStore();
