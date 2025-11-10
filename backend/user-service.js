'use strict';

import * as path from 'path';
import express from 'express';
import * as mysql from 'mysql2/promise';
import * as uuid from "uuid";
import * as bcrypt from "bcrypt";
import passport from "passport";
import { HexToUUID, DbActions } from "./model/DbActions.js"
import { injectProductActions } from "./model/db-scheme.js"
import { injectUsers } from "./passport-conf.js"
import methodOverride from 'method-override'
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import * as fs from "fs";
import multer from "multer"
import cookieParser from "cookie-parser"
import jwt from "jsonwebtoken"
import * as initPassport from "./passport-conf.js";
import { sequelize as Db } from "./model/db-scheme.js";
//import DbState from "../model/DbState.js"
import { fn, col } from "sequelize"


let Users = null;
let UserPasswords = null;
let Products = null;
let Reviews = null;
let Purchases = null;
let PurchaseProducts = null;
let modelRefs = null;
let isDbLoaded = false;

import dotenv from 'dotenv';
dotenv.config();

const getModelRef = key => { return modelRefs[key] }

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);//join(dirname(__filename), "..");

var app = express();

//JSON responses use of
app.use(express.json());

//Passport js initialization
initPassport.Initialize(passport);
app.use(passport.initialize());

app.use(methodOverride("_method"));

//Cookie use of
app.use(cookieParser());

app.set('port', process.env.USER_SERVICE_PORT);

app.use((req, res, next) => {
    console.log('Request:', req.method, req.url);
    next();
});

var server = app.listen(app.get('port'), async function () {
    console.log(`Listening on port ${app.get('port') }.`);

    //If database doesn't exist
    const conn = await mysql.createConnection({
        host: "db-master",
        user: process.env.MYSQL_USER,
        password: process.env.MYSQL_PASSWORD
    })
    await conn.execute(`CREATE DATABASE IF NOT EXISTS ${process.env.DB_NAME}`);
    await conn.end();

    await Db.sync();

    Users = new DbActions(Db.models.Users, getModelRef);
    injectUsers(Users);

    UserPasswords = new DbActions(Db.models.UserPasswords, getModelRef);
    Reviews = new DbActions(Db.models.Reviews, getModelRef);
    Purchases = new DbActions(Db.models.Purchases, getModelRef);
    PurchaseProducts = new DbActions(Db.models.PurchaseProducts, getModelRef);

    Products = new DbActions(Db.models.Products, getModelRef);
    injectProductActions(Products);

    modelRefs = {
        Users: Db.models.Users,
        UserPasswords: Db.models.UserPasswords,
        Products: Db.models.Products,
        Purchases: Db.models.Purchases,
        PurchaseProducts: Db.models.PurchaseProducts,
        Reviews: Db.models.Reviews
    };

    isDbLoaded = true;
    console.log("Database synchronized successfully.");

    //Creates default admin account at the init of database. To learn more, check /api/register endpoint.
    if (await Db.models.Users.count() == 0) {
        const id = uuid.v4();

        await Users.Insert({
            Id: id,
            FirstName: "Admin",
            LastName: "Account",
            Username: "admin",
            Email: process.env.ADMIN_EMAIL,
            Town: "Warsaw",
            Street: "Grodzka 13",
            PostalCode: "12-345",
            Phone: "+48123456789",
            IsAdmin: 1,
            Type: "Company",
            Avatar: "/avatar//default.jpg"
        }, true);

        const salt = bcrypt.genSaltSync(10);
        const hash = bcrypt.hashSync(process.env.ADMIN_PASSWORD, salt);
        await UserPasswords.Insert({ UserId: id, PasswordHash: hash }, true);
    }

    console.log("Service successfully loaded.");
});

app.use("/avatars", express.static("avatars"));

//Total max size of files in request = 60 MB
const upload = multer({ limits: { fileSize: 60 * 1024 * 1024 } });

//Authentication
const IsAuthenticated = async (req, res, next) => {
    passport.authenticate("jwt", { session: false }, (err, user) => {
        if (err || user == false)
            return res.status(401).send();
        
        req.user = user;
        next();
    })(req, res, next);
}

app.get("/api/health-check", (_, res) => res.status(isDbLoaded ? 200 : 503).send()); 

//Loads user's session if exists
app.get("/api/check-auth", IsAuthenticated, (req, res) => {
    return res.json({ User: req.user });
});

app.post("/api/register", upload.array("Avatar", 1), async (req, res) => {
    let {
        Password1: pass1,
        Password2: pass2,
        Username: uname,
        FirstName: fName,
        LastName: lName,
        Email: email,
        Avatar: avatar,
        Type: type
    } = req.body || {};

    if (!pass1 || !pass2 || !uname || !fName || !lName || !email || pass1 != pass2)
        return res.status(400).json({ error: "Failed to register user. (Invalid data)" });

    try {
        const id = uuid.v4();

        //Uploads avatar on server
        req.files?.forEach(file => {
            const img = `${id}.jpg`
            const p = path.join("avatars", img);

            avatar = path.join("avatars", img).replaceAll("\\", "//");

            fs.writeFileSync(p, file.buffer);
        })

        //In comparison to ordinary user, company has avatar
        if (avatar != undefined)
            type = "Company";
        else {
            type = "Customer";
            avatar = null;
        }

        //Password hash creation
        const salt = bcrypt.genSaltSync(10);
        const hash = bcrypt.hashSync(pass1, salt);

        //Inserts user into database
        await Users.Insert({
            Username: uname, FirstName: fName, Avatar: avatar,
            LastName: lName, Email: email, Type: type, Id: id,
            Town: req.body.Town, Street: req.body.Street, Phone: req.body.Phone,
            PostalCode: req.body.PostalCode
        }, true);

        //Inserts User's password hash into database
        await UserPasswords.Insert({ UserId: id, PasswordHash: hash }, true)

        return res.json({ message: "User has been registered successfully.", error: null });
    }
    catch (error) {
        return res.status(400).json({ error: 'Failed to register user.' });
    }
});

app.post("/api/login", async (req, res) => {
    try {
        const user = await Users.Select({
            Email: req.body.Email,
            Columns: ["Id", "IsAdmin", "FirstName", "LastName",
                "Username", "Email", "Avatar", "Type"],
            Join: {
                Table: "UserPasswords",
                Columns: ["PasswordHash"]
            }
        }, false, "Email").then(x => {
            if (x.error == null) {
                x.response.Id = HexToUUID(x.response.Id);
                return x.response;
            }
        });

        if (user == null) 
            return res.status(400).json({ error: "Account with this Email wasn't found." });

        const checkPassword = async (email, password) => {
            try { return bcrypt.compareSync(password, user.PasswordHash); }
            catch (err) { return false; }
        };

        if (await checkPassword(req.body.Email, req.body.Password)) {
            const token = jwt.sign({ Id: user.Id },
                process.env.JWT_TOKEN_KEY, {
                expiresIn: req.RememberMe ? "14d" : "2h"
            })

            const r = {
                User: {
                    ...user,
                    IsCompany: user.Avatar != null
                },
                Token: token
            }

            return res.json(r);
        }
        else
            return res.status(400).json({ error: "The log in hasn't succeed." });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});

app.get("/api/profile", async (req, res) => {
    try {
        if (req.query.Id != undefined) {
            //Gets average rating of company's products
            const query = new URLSearchParams({ UserId: req.query.Id })
            const avg = await fetch(`http://product-service:3002/api/review/company-avg?${query}`, { method: "GET" }).then(async r => await r.json()).then(r => r.Avg);
            
            //Gets company's details
            req.query["Columns"] = ["Username", "CreatedAt", "Avatar"];
            const r = await Users.Select(req.query);

            if (r.error == null) {
                //If it's ordinary user
                if (r.response.Avatar == null)
                    return res.status(400).json({ error: "This isn't Id of Company." });

                //Conversion of rating to percentage
                r.response.setDataValue("Avg", avg != null ? (avg / 5 * 100).toFixed(2) : null);

                return res.json(r);
            }
            else
                return res.status(400).json({ error: `Company with Id = ${req.query.Id} doesn't exist.` });
        }
        else
            return res.status(400).json({ error: "Undefined Id." });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});

app.post("/api/change-email", IsAuthenticated, async (req, res) => {
    if (req.body.Email != undefined) {
        const r = await Users.Update({ Id: req.user.Id, Email: req.body.Email });

        return r.error == null ?
            res.json({ message: "Email has been successfully changed." }) :
            res.status(400).json(r);
    }
    else
        return res.status(500).json({ error: "Undefined email." });
});

app.post("/api/change-password", IsAuthenticated, async (req, res) => {
    const {
        Password1: pass1,
        Password2: pass2
    } = req.body || {};

    if (pass1 == pass2 && pass1 != undefined) {
        try {
            const salt = bcrypt.genSaltSync(10);
            const hash = bcrypt.hashSync(pass1, salt);
            const body = { PasswordHash: hash, UserId: req.user.Id };

            await UserPasswords.Update(body, "UserId");
            return res.json({ message: "Password has been changed successfully." });
        }
        catch (err) { return res.status(400).json({ error: err.message }) }
    }
    else
        return res.status(400).json({ error: "Invalid data." });
});