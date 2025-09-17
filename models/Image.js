import mongoose from "mongoose";

const imageSchema = new mongoose.Schema({
  filename: String,
  data: String,       
  contentType: String 
});

export default mongoose.model("Image", imageSchema);
