import mongoose from "mongoose";
const schema = new mongoose.Schema({
  sessionId: {type:String, required:true, unique:true},
  accountId: {type:String, required:true},
  expiresAt: {type:Date, required:true}
});
schema.index({expiresAt:1}, {expireAfterSeconds:0});
export default mongoose.model("AccountSession", schema);
