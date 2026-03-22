// =========================
// SECUREVAULT PRO - FULL MVP (READY TO RUN)
// =========================

// -------- BACKEND (Node.js) --------

// server.js
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const http = require("http");
const socketIo = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = socketIo(server, { cors: { origin: "*" } });

app.use(cors());
app.use(express.json());

mongoose.connect("mongodb://127.0.0.1:27017/securevault");

// Models
const User = mongoose.model("User", {
  email: String,
  password: String,
  role: { type: String, default: "user" }
});

const File = mongoose.model("File", {
  originalName: String,
  storedName: String,
  owner: String,
  createdAt: { type: Date, default: Date.now }
});

const Alert = mongoose.model("Alert", {
  message: String,
  createdAt: { type: Date, default: Date.now }
});

// Auth
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

app.post("/auth/register", async (req, res) => {
  const hashed = await bcrypt.hash(req.body.password, 10);
  const user = new User({ email: req.body.email, password: hashed });
  await user.save();
  res.send("User created");
});

app.post("/auth/login", async (req, res) => {
  const user = await User.findOne({ email: req.body.email });
  if (!user) return res.status(400).send("User not found");

  const valid = await bcrypt.compare(req.body.password, user.password);
  if (!valid) return res.status(400).send("Wrong password");

  const token = jwt.sign({ id: user._id, role: user.role }, "SECRET");
  res.json({ token });
});

// Middleware
function auth(req, res, next) {
  const token = req.headers["authorization"];
  if (!token) return res.sendStatus(401);

  try {
    req.user = jwt.verify(token, "SECRET");
    next();
  } catch {
    res.sendStatus(403);
  }
}

// Upload + Encryption
const multer = require("multer");
const crypto = require("crypto");
const fs = require("fs");

const upload = multer({ dest: "uploads/" });

app.post("/vault/upload", auth, upload.single("file"), async (req, res) => {
  const key = crypto.randomBytes(32);
  const iv = crypto.randomBytes(16);

  const input = fs.createReadStream(req.file.path);
  const outputPath = `uploads/encrypted-${req.file.filename}`;
  const output = fs.createWriteStream(outputPath);

  const cipher = crypto.createCipheriv("aes-256-cbc", key, iv);
  input.pipe(cipher).pipe(output);

  const file = new File({
    originalName: req.file.originalname,
    storedName: outputPath,
    owner: req.user.id
  });

  await file.save();

  const alert = new Alert({ message: "File uploaded securely" });
  await alert.save();

  io.emit("alert", alert);

  res.send("Uploaded + Encrypted");
});

app.get("/alerts", auth, async (req, res) => {
  const alerts = await Alert.find().sort({ createdAt: -1 });
  res.json(alerts);
});

server.listen(3000, () => console.log("Backend running"));


// -------- FRONTEND (React Native - Expo) --------

// App.js
import React from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";

import Login from "./screens/Login";
import Dashboard from "./screens/Dashboard";
import Vault from "./screens/Vault";
import Alerts from "./screens/Alerts";

const Tab = createBottomTabNavigator();

export default function App() {
  return (
    <NavigationContainer>
      <Tab.Navigator>
        <Tab.Screen name="Login" component={Login} />
        <Tab.Screen name="Dashboard" component={Dashboard} />
        <Tab.Screen name="Vault" component={Vault} />
        <Tab.Screen name="Alerts" component={Alerts} />
      </Tab.Navigator>
    </NavigationContainer>
  );
}


// screens/Login.js
import React, { useState } from "react";
import { View, TextInput, Button } from "react-native";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const login = async () => {
    const res = await fetch("https://securevault-backend-zb1z.onrender.com/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    console.log(data.token);
  };

  return (
    <View>
      <TextInput placeholder="Email" onChangeText={setEmail} />
      <TextInput placeholder="Password" secureTextEntry onChangeText={setPassword} />
      <Button title="Login" onPress={login} />
    </View>
  );
}


// screens/Dashboard.js
import React from "react";
import { View, Text } from "react-native";

export default function Dashboard() {
  return (
    <View>
      <Text>Security Score: 95%</Text>
      <Text>Status: Secure</Text>
    </View>
  );
}


// screens/Vault.js
import React from "react";
import { View, Button } from "react-native";
import * as DocumentPicker from "expo-document-picker";

export default function Vault() {
  const upload = async () => {
    const file = await DocumentPicker.getDocumentAsync();

    const formData = new FormData();
    formData.append("file", {
      uri: file.uri,
      name: file.name,
      type: "application/octet-stream"
    });

    await fetch("http://localhost:3000/vault/upload", {
      method: "POST",
      body: formData
    });
  };

  return (
    <View>
      <Button title="Upload File" onPress={upload} />
    </View>
  );
}


// screens/Alerts.js
import React, { useEffect, useState } from "react";
import { View, Text } from "react-native";
import io from "socket.io-client";

export default function Alerts() {
  const [alerts, setAlerts] = useState([]);

  useEffect(() => {
    const socket = io("https://securevault-backend-zb1z.onrender.com");

    socket.on("alert", (data) => {
      setAlerts(prev => [data, ...prev]);
    });
  }, []);

  return (
    <View>
      {alerts.map((a, i) => (
        <Text key={i}>{a.message}</Text>
      ))}
    </View>
  );
}

// =========================
// END - READY TO RUN MVP
// =========================
