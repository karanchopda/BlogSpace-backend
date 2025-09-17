import express from "express";
import multer from "multer";
import path from "path";
import Blog from "../models/Blog.js";
import { verifyToken } from "../middleware/authMiddleware.js";

const router = express.Router();

// ---------------- Multer setup for image uploads ----------------
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, "uploads/"),
  filename: (req, file, cb) =>
    cb(null, Date.now() + path.extname(file.originalname)),
});
const upload = multer({ storage });

// ---------------- Create blog ----------------
router.post("/", verifyToken, upload.single("image"), async (req, res) => {
  try {
    const { title, content, category } = req.body;
    if (!title || !content) {
      return res
        .status(400)
        .json({ message: "Title and content are required" });
    }

    const blog = new Blog({
      title,
      content,
      category,
      author: req.user.id,
      image: req.file ? `/uploads/${req.file.filename}` : null,
    });

    await blog.save();
    res.status(201).json(blog);
  } catch (error) {
    console.error("❌ Error creating blog:", error.message);
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

// ---------------- Get all blogs ----------------
router.get("/", async (req, res) => {
  try {
    const blogs = await Blog.find()
      .populate("author", "username email")
      .sort({ createdAt: -1 });
    res.json(blogs);
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
});

// ---------------- Get single blog ----------------
router.get("/:id", async (req, res) => {
  try {
    const blog = await Blog.findById(req.params.id)
      .populate("author", "username email")
      .populate("comments.user", "username email")
      .populate("likes", "username email");

    if (!blog) return res.status(404).json({ message: "Blog not found" });

    res.json(blog);
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

// ---------------- Update blog ----------------
router.put("/:id", verifyToken, upload.single("image"), async (req, res) => {
  try {
    const { title, content, category } = req.body;

    const updateData = {};
    if (title) updateData.title = title;
    if (content) updateData.content = content;
    if (category) updateData.category = category;
    if (req.file) updateData.image = `/uploads/${req.file.filename}`;

    const updatedBlog = await Blog.findOneAndUpdate(
      { _id: req.params.id, author: req.user.id },
      { $set: updateData },
      { new: true }
    );

    if (!updatedBlog) {
      return res
        .status(403)
        .json({ message: "Not authorized to update this blog" });
    }

    res.json(updatedBlog);
  } catch (error) {
    console.error("❌ Error updating blog:", error.message);
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

// ---------------- Delete blog ----------------
router.delete("/:id", verifyToken, async (req, res) => {
  try {
    const deletedBlog = await Blog.findOneAndDelete({
      _id: req.params.id,
      author: req.user.id,
    });

    if (!deletedBlog) {
      return res
        .status(403)
        .json({ message: "Not authorized to delete this blog" });
    }

    res.json({ message: "Blog deleted successfully" });
  } catch (error) {
    console.error("❌ Error deleting blog:", error.message);
    res.status(500).json({ message: "Server error" });
  }
});

// ---------------- Like / Unlike blog ----------------
router.put("/:id/like", verifyToken, async (req, res) => {
  try {
    const blog = await Blog.findById(req.params.id);
    if (!blog) return res.status(404).json({ message: "Blog not found" });

    const userId = req.user.id;
    if (blog.likes.includes(userId)) {
      // Unlike
      blog.likes = blog.likes.filter(
        (id) => id.toString() !== userId.toString()
      );
    } else {
      // Like
      blog.likes.push(userId);
    }
    await blog.save();

    const populatedBlog = await Blog.findById(blog._id).populate(
      "likes",
      "username email"
    );

    res.json({ likes: populatedBlog.likes });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

// ---------------- Get all liked users ----------------
router.get("/:id/likes", async (req, res) => {
  try {
    const blog = await Blog.findById(req.params.id).populate(
      "likes",
      "username email"
    );

    if (!blog) return res.status(404).json({ message: "Blog not found" });

    res.json(blog.likes);
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

// ---------------- Add comment ----------------
router.post("/:id/comments", verifyToken, async (req, res) => {
  try {
    const { text } = req.body;
    if (!text)
      return res.status(400).json({ message: "Comment text is required" });

    const blog = await Blog.findById(req.params.id);
    if (!blog) return res.status(404).json({ message: "Blog not found" });

    const comment = { user: req.user.id, text };
    blog.comments.push(comment);
    await blog.save();

    const populatedBlog = await Blog.findById(blog._id).populate(
      "comments.user",
      "username email"
    );
    res.status(201).json(populatedBlog.comments);
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

// ---------------- Edit comment ----------------
router.put("/:id/comments/:commentId", verifyToken, async (req, res) => {
  try {
    const { text } = req.body;
    if (!text)
      return res.status(400).json({ message: "Comment text is required" });

    const blog = await Blog.findById(req.params.id);
    if (!blog) return res.status(404).json({ message: "Blog not found" });

    const comment = blog.comments.id(req.params.commentId);
    if (!comment)
      return res.status(404).json({ message: "Comment not found" });

    if (comment.user.toString() !== req.user.id) {
      return res
        .status(403)
        .json({ message: "Not authorized to edit this comment" });
    }

    comment.text = text;
    await blog.save();

    const populatedBlog = await Blog.findById(blog._id).populate(
      "comments.user",
      "username email"
    );
    res.json(populatedBlog.comments);
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

// ---------------- Delete comment ----------------
router.delete("/:id/comments/:commentId", verifyToken, async (req, res) => {
  try {
    const blog = await Blog.findById(req.params.id);
    if (!blog) return res.status(404).json({ message: "Blog not found" });

    const comment = blog.comments.id(req.params.commentId);
    if (!comment)
      return res.status(404).json({ message: "Comment not found" });

    if (comment.user.toString() !== req.user.id) {
      return res
        .status(403)
        .json({ message: "Not authorized to delete this comment" });
    }

    comment.deleteOne();
    await blog.save();

    const populatedBlog = await Blog.findById(blog._id).populate(
      "comments.user",
      "username email"
    );
    res.json(populatedBlog.comments);
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

export default router;
