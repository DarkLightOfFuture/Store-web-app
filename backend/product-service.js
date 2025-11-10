'use strict';

import * as path from 'path';
import express from 'express';
import * as uuid from "uuid";
import { DbActions } from "./model/DbActions.js"
import { injectUsers } from "./passport-conf.js"
import passport from "passport";
import * as initPassport from "./passport-conf.js";
import methodOverride from 'method-override'
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import * as fs from "fs";
import multer from "multer"
import cookieParser from "cookie-parser"
import { sequelize as Db, injectProductActions } from "./model/db-scheme.js";
import redis from "redis";
import { fn, col } from "sequelize"

let Users = null;
let UserPasswords = null;
let Products = null;
let Reviews = null;
let Purchases = null;
let PurchaseProducts = null;
let modelRefs = null;
let isServiceLoaded = false;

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

app.set('port', process.env.PRODUCT_SERVICE_PORT);

app.use((req, res, next) => {
    console.log('Request:', req.method, req.url);
    next();
});

const client = redis.createClient({
    url: 'redis://redis-service:6379'
});
await client.connect();

var server = app.listen(app.get('port'), async function () {
    console.log(`Listening on port ${app.get('port')}.`);

    // User service health check and references assigning
    let canDbLoad = false;
    const attempts = 5;
    let i = 0;

    while (i < attempts) {
        await new Promise(r => setTimeout(r, 2000 + (i == 0 ? 18000 : 0)));
        console.log(`${i + 1} attempt to connect with user service.`);

        try {
            if ((canDbLoad = await fetch("http://user-service:3001/api/health-check", { method: "GET" }).then(r => r.ok)) == false && i + 1 == attempts) {
                server.close(() => {
                    console.log("User service isn't responding. Product service has been shut down.")
                    process.exit(0);
                })
            }
            else if (canDbLoad) {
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

                isServiceLoaded = true;
                console.log("Service successfully loaded.");
                break;
            }
        }
        catch (err) {
            if (i + 1 == attempts) {
                console.log("User service isn't responding. Product service has been shut down.")
                process.close(0);
            }
        }

        i++;
    }
});

app.use("/images", express.static("images"));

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

app.get("/api/health-check", (_, res) => res.status(isServiceLoaded ? 200 : 503).send()); 

//Products

app.post("/api/product/add", IsAuthenticated, upload.array("Images", 12), async (req, res) => {
    if (req.user.IsCompany) {
        //Paths to images in folder
        let paths = [];
        const id = uuid.v4();
        //Image's index in folder
        let ind = 0;

        const dir = path.join("images", id); 

        //Create images' folder
        fs.mkdirSync(dir, { recursive: true });

        //Uploads product's images on server
        req.files?.forEach(file => {
            const fName = `${++ind}.jpg`;

            const p = path.join(dir, fName);
            paths.push("/" + path.join("images", id, fName).replaceAll("\\", "//"));

            fs.writeFileSync(p, file.buffer,
                err => res.status(400).
                    json({ error: "Files haven't been uploaded successfully." }));
        });

        req.body.UserId = req.user.Id;
        req.body.ImgPaths = paths;

        try {
            const r = await Products.Insert(req.body);

            return r.error == null
                ? res.json({ message: "Product has been added successfully." })
                : res.status(400).json(r);
        }
        catch (err) {
            return res.status(400).json({ error: err.message });
        }

    }
    else
        return res.status(403).send();
});

app.post("/api/product/get", async (req, res) => {
    try {
        const cacheKey = `product:${JSON.stringify(req.body)}`;
        const cached = await client.get(cacheKey);

        if (cached) 
            return res.json(JSON.parse(cached));

        const r = await Products.Select(req.body);

        if (r.error == null) {
            await client.setEx(cacheKey, 300, JSON.stringify(r));
            return res.json(r);
        }
        
        return res.status(400).json(r);
        
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});

app.get("/api/product/getmany", async (req, res) => {
    try {
        const cacheKey = `product:${JSON.stringify(req.body)}`;
        const cached = await client.get(cacheKey);

        if (cached) 
            return res.json(JSON.parse(cached));

        const r = await Products.Select(req.query, true);

        if (r.error == null) {
            await client.setEx(cacheKey, 300, JSON.stringify(r));
            return res.json(r);
        }
        
        return res.status(400).json(r);
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});

app.post("/api/product/update", IsAuthenticated, upload.array("Images", 12), async (req, res) => {
    const id = req.body["Id"];

    if (id != undefined) {
        try {
            req.body["Columns"] = ["UserId"];
            const product = await Products.Select(req.body).then(x => x.response);
            delete req.body["Columns"];

            if (product.get("UserId") == req.user.Id) {
                let paths = [];

                //Prevents CrrPaths, DelPaths from being string or NULL

                if (req.body.CrrPaths == undefined)
                    req.body.CrrPaths = [];
                else if (typeof req.body.CrrPaths == "string")
                    req.body.CrrPaths = [req.body.CrrPaths]

                if (req.body.DelPaths == undefined)
                    req.body.DelPaths = [];
                else if (typeof req.body.DelPaths == "string")
                    req.body.DelPaths = [req.body.DelPaths];

                req.body.CrrPaths.forEach(el => paths.push(el));

                const indices = req.body.CrrPaths.concat(req.body.DelPaths).map(el => {
                    const splited = el.split("//");

                    return parseInt(splited[splited.length - 1].split(".")[0]);
                });

                //first available image's index in folder (autoincrement)
                let ind = Math.max(...indices);

                const dir = path.join("images", req.body["Id"]);

                //Deletes old images of product
                req.body.DelPaths.forEach(el => {
                    const p = path.join(dir, el.split("//")[2]);

                    fs.unlink(p, (err) => {
                        if (err)
                            console.log(`Cannot delete file: ${p}`);
                    });
                });

                delete req.body.CrrPaths;
                delete req.body.DelPaths;

                //Adds new images of product
                req.files.forEach(file => {
                    const fName = `${++ind}.jpg`;

                    const p = path.join(dir, fName);
                    paths.push("/" + path.join("images", req.body["Id"], fName).replaceAll("\\", "//"));

                    fs.writeFileSync(p, file.buffer,
                        err => res.status(400).
                            json({ error: "Files haven't been uploaded successfully." }));
                });
                req.body.ImgPaths = paths;

                const r = await Products.Update(req.body);

                return r.error == null
                    ? res.json({ message: "Product has been updated successfully." })
                    : res.status(400).json(r);
            }
            else
                return res.status(400).json({ error: "You haven't permission for this action" });
        }
        catch (err) {
            return res.status(400).json({ error: err.message });
        }
    }
    else
        return res.status(400).json({ error: "The id wasn't inserted." });
});

app.delete("/api/product/remove", IsAuthenticated, async (req, res) => {
    const id = req.query["Id"];

    if (id != undefined) {
        try {
            let product;

            if (!req.user.IsAdmin) {
                req.query["Columns"] = ["UserId"];
                product = await Products.Select(req.query).then(x => x.response);
            }

            if (req.user.IsAdmin || product.UserId == req.user.Id) {
                const dir = path.join("images", id);

                //Deletes images of product
                fs.rm(dir, { recursive: true }, (err) => {
                    if (err)
                        console.log(`Cannot delete directory: ${dir}`);
                });

                const r = await Products.Remove(req.query);
                return res.json({ message: "Product has been removed successfully." });
            }
            else
                return res.status(401).json({ message: null, error: "You haven't permission for this action" });
        }
        catch (err) {
            return res.status(400).json({ error: err.message });
        }
    }
    else
        return res.status(400).json({ message: null, error: "The id wasn't inserted." });
});

//Reviews

app.post("/api/review/add", IsAuthenticated, async (req, res) => {
    try {
        req.body.UserId = req.user.Id;
        const r = await Reviews.Insert(req.body);

        return r.error == null
            ? res.json({ message: "Review has been added successfully.", error: null })
            : res.status(400).json({ message: null, error: r.error });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});

app.delete("/api/review/remove", IsAuthenticated, async (req, res) => {
    const id = req.query["Id"];

    if (id != undefined) {
        try {
            req.query["Columns"] = ["UserId"];
            let review = await Reviews.Select(req.query).then(x => x.response);
            
            if (req.user.IsAdmin || review.UserId == req.user.Id) {
                const r = await Reviews.Remove(req.query);

                return r.error == null ?
                    res.json({ message: "Review has been removed successfully." }) :
                    res.status(400).json({ error: r.error });
            }
            else
                return res.status(401).json({ message: null, error: "You haven't permission for this action" });
        }
        catch (err) {
            return res.status(400).json({ error: err.message });
        }
    }
    else
        return res.status(400).json({ message: null, error: "The id wasn't inserted." });
});

app.get("/api/review/getmany", async (req, res) => {
    try {
        const cacheKey = `review:${JSON.stringify(req.body)}`;
        const cached = await client.get(cacheKey);

        if (cached) 
            return res.json(JSON.parse(cached));

        const r = await Reviews.Select(req.query, true);

        if (r.error == null) {
            await client.setEx(cacheKey, 300, JSON.stringify(r));
            return res.json(r);
        }
        
        return res.status(400).json(r);
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});

//Return company average rating
app.get("/api/review/company-avg", async (req, res) => {
    try {
        const cacheKey = `company-avg:${JSON.stringify(req.body)}`;
        const cached = await client.get(cacheKey);

        if (cached) 
            return res.json(JSON.parse(cached));

        const cleanUserId = req.query.UserId?.replaceAll("-", '');

        const r = await Db.models.Reviews.findOne({
            attributes: [[fn("AVG", col("Value")), "Avg"]],
            include: [
                { model: getModelRef("Products"), attributes: [], required: true },
                { model: getModelRef("Users"), attributes: [], required: true },
            ],
            where: { UserId: Buffer.from(cleanUserId, 'hex') },
            raw: true
        });

        await client.setEx(cacheKey, 300, JSON.stringify(r));
        return res.json(r);
    }
    catch (err) { return res.json({ error: err.message }) };
});

//Purchases

app.post("/api/purchase/add", async (req, res, next) => {
    try {
        const id = uuid.v4();
        req.body.Id = id;

        //Purchase with user's Id instead of its details
        if (req.body.FirstName == undefined) {
            await new Promise((resolve, reject) => {
                IsAuthenticated(req, res, (err) => {
                    if (err) {
                        res.status(400).json({ error: "Invalid data." });
                        reject();
                    }
                    else {
                        req.body.UserId = req.user.Id;
                        resolve();
                    }           
                });
            });
        }

        const products = req.body["Products"];
        delete req.body["Products"];

        const r = await Purchases.Insert(req.body, true);

        if (r.error != null)
            return res.status(400).json({ message: null, error: r.error });

        await Promise.all(products.map(async (el) => {
            return PurchaseProducts.Insert({
                Id: el.Id,
                PurchaseId: id,
                Amount: el.Amount
            }, true);
        }));

        return res.json({ message: "Purchase has been added successfully.", error: null });
    }
    catch (err) {
        return res.json({ message: null, error: err.message });
    }
});