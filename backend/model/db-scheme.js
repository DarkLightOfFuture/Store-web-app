import { Sequelize, DataTypes, literal } from "sequelize"

const sequelize = new Sequelize(process.env.DB_NAME, null, null, { 
    dialect: "mysql", 
    replication: {
        read: [{ host: 'db-slave', username: process.env.MYSQL_USER, password: process.env.REPLICATION_PASSWORD }],
        write: { host: 'db-master', username: process.env.MYSQL_USER, password: process.env.MYSQL_PASSWORD }
    }
});
export { sequelize };

let ProductsActions = null;
export function injectProductActions(val) { ProductsActions = val; }

const hexToUUID = (val) => `${val.substring(0, 8)}-${val.substring(8, 12)}-${val.substring(12, 16)}-${val.substring(16, 20)}-${val.substring(20, 32)}`

//Forbidden Columns
const fObjCols = {
    Reviews: ["Id", "CreatedAt"],
    Products: ["RatingCount", "Rating", "TotalRatings", "Bought", "CreatedAt"],
    Purchases: [],
    Users: []
};

function resetForbiddenColVals(model, el, cols, isUpdate = false) {
    const normalizeId = (hex) => {
        // Ordinary integer id
        if (typeof hex != "string")
            return hex;

        // UUID
        hex = hex.toLowerCase();
        return hexToUUID(hex);
    }

    if (!isUpdate) {
        const defaultValues = model.rawAttributes;

        const isAny = cols.some(key => {
            if (fObjCols[model.tableName].filter(x => x != "CreatedAt").includes(key) && el[key] != defaultValues[key].defaultValue) {
                el[key] = defaultValues[key].defaultValue;
                return true;
            } 

            return false;
        });

        if (isAny)
            appLog(`Author of ${model.tableName.slice(0, -1).toLowerCase()} with Id = ${normalizeId(el.Id)} tried to insert forbidden columns`);
    }
    else {
        const isAny = cols.some(key => {
            if (fObjCols[model.tableName].includes(key) && el.changed(key)) {
                el[key] = el.previous(key);
                return true;
            }

            return false;
        });

        if (isAny)
            appLog(`Author of ${model.tableName.slice(0, -1).toLowerCase()} with Id = ${normalizeId(el.Id)} tried to update forbidden columns`);
    }
}

const Users = sequelize.define("Users", {
    Id: {
        primaryKey: true,
        type: 'BINARY(16)',
        allowNull: false
    },
    FirstName: {
        type: DataTypes.STRING(25),
        allowNull: false,
    },
    LastName: {
        type: DataTypes.STRING(25),
        allowNull: false,
    },
    Username: {
        type: DataTypes.STRING(25),
        allowNull: false,
        unique: true
    },
    Email: {
        type: DataTypes.STRING(30),
        allowNull: false,
        unique: true
    },
    Town: {
        type: DataTypes.STRING(50),
        allowNull: false,
    },
    Street: {
        type: DataTypes.STRING(50),
        allowNull: false,
    },
    PostalCode: {
        type: DataTypes.STRING(10),
        allowNull: false,
    },
    Phone: {
        type: DataTypes.STRING(12),
        allowNull: false,
    },
    IsAdmin: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false
    },
    CreatedAt: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW
    },
    Type: {
        type: DataTypes.ENUM('Company', "Customer"),
        allowNull: false
    },
    Avatar: {
        type: DataTypes.STRING(150)
    }
}, {
    define: { isUUID: true },
    timestamps: false
});

const UserPasswords = sequelize.define("UserPasswords", {
    UserId: {
        primaryKey: true,
        type: 'BINARY(16)',
        allowNull: false,
        foreignKey: true,
        references: {
            model: "Users",
            key: "Id"
        },
        onDelete: "CASCADE"
    },
    PasswordHash: {
        type: DataTypes.STRING(60),
        allowNull: false
    }
}, { timestamps: false });

const Products = sequelize.define('Products', {
    Id: {
        type: 'BINARY(16)',
        allowNull: false,
        primaryKey: true,
    },
    Title: {
        type: DataTypes.STRING(100),
        allowNull: false,
    },
    Description: {
        type: DataTypes.STRING(5000),
        defaultValue: null,
    },
    RawDescription: {
        type: DataTypes.STRING(5000),
        defaultValue: null,
    },
    Price: {
        type: DataTypes.DECIMAL(10, 2),
        allowNull: false,
        unsigned: true, 
    },
    ImgPaths: {
        type: DataTypes.JSON,
    },
    Cond: {
        type: DataTypes.ENUM('brand new', 'damaged', 'used'),
        allowNull: false,
    },
    Amount: {
        type: DataTypes.INTEGER.UNSIGNED,
        allowNull: false,
    },
    Category: {
        type: DataTypes.ENUM('House', 'Clothes', 'Games', 'Automotive', 'Electronics', 'Health'),
        allowNull: false,
    },
    TotalRatings: {
        type: DataTypes.DOUBLE(32, 4),
        unsigned: true,
        defaultValue: 0,
    },
    RatingCount: {
        type: DataTypes.MEDIUMINT.UNSIGNED,
        defaultValue: 0,
    },
    Rating: {
        type: DataTypes.DOUBLE(7, 4),
        unsigned: true,
        defaultValue: 0.0,
    },
    Bought: {
        type: DataTypes.INTEGER.UNSIGNED,
        defaultValue: 0,
    },
    CreatedAt: {
        type: DataTypes.DATE,
        defaultValue: DataTypes.NOW,
    },
    UserId: {
        type: 'BINARY(16)', 
        allowNull: false,
        references: {
            model: "Users",
            key: "Id"
        },
        onDelete: "CASCADE"
    },
}, {
    hooks: {
        beforeCreate: async (product, options) => resetForbiddenColVals(Products, product, fObjCols["Products"]),
        beforeUpdate: async (product, options) => {
            if (options.fromApi)
                resetForbiddenColVals(Products, product, fObjCols["Products"], true);
        },
    },
    define: { isUUID: true },
    timestamps: false
});

const Reviews = sequelize.define('Reviews', {
    Id: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true,
        allowNull: false,
    },
    Value: {
        type: DataTypes.DOUBLE(3, 1),
        allowNull: false,
    },
    Comment: {
        type: DataTypes.STRING(2000),
        allowNull: true, 
    },
    CreatedAt: {
        type: DataTypes.DATE, 
        defaultValue: DataTypes.NOW,
        allowNull: false,
    },
    UserId: {
        type: 'BINARY(16)', 
        allowNull: false,
        references: {
            model: 'Users', 
            key: 'Id',
        },
        onDelete: 'CASCADE', 
    },
    ProductId: {
        type: 'BINARY(16)', 
        allowNull: false,
        references: {
            model: 'Products',
            key: 'Id', 
        },
        onDelete: 'CASCADE',
    },
}, {
    hooks: {
        afterCreate: async (review) => {
            try {
                if (ProductsActions == null) return;
                
                const product = await ProductsActions.Select({
                    Id: review.ProductId.val.substring(15, 51),
                    Columns: ["Id", "RatingCount", "TotalRatings", "Rating"]
                }).then(x => x.response);

                if (product != null) {
                    let body = {};
                    body.RatingCount = product.RatingCount + 1;
                    body.TotalRatings = product.TotalRatings + review.Value;
                    body.Rating = body.RatingCount > 0 ? body.TotalRatings / body.RatingCount : 0;
                    body.Id = product.Id;
                    
                    await ProductsActions.Update(body);
                }
            }
            catch (err) {
                appLog("Failed to update product's rating:", err.message);
            }
        },
        afterDestroy: async (review, options) => {
            try {
                if (ProductsActions == null) return;

                const product = await ProductsActions.Select({
                    Id: Buffer.from(review.ProductId, 'binary').toString('hex'),
                    Columns: ["Id", "RatingCount", "TotalRatings", "Rating"]
                }).then(x => x.response);
                
                if (product != null) {
                    let body = {};
                    body.RatingCount = product.RatingCount - 1;
                    body.TotalRatings = product.TotalRatings - review.Value;
                    body.Rating = body.RatingCount > 0 ? body.TotalRatings / body.RatingCount : 0;
                    body.Id = product.Id;

                    await ProductsActions.Update(body);
                }
            }
            catch (err) {
                appLog("Failed to properly remove review:", err.message);
            }
        },
        beforeCreate: async (review, options) => resetForbiddenColVals(Reviews, review, fObjCols["Reviews"])
    },
    timestamps: false
});

const Purchases = sequelize.define('Purchases', {
    Id: {
        type: 'BINARY(16)',
        allowNull: false,
        primaryKey: true,
    },
    CreatedAt: {
        type: DataTypes.DATE,
        defaultValue: DataTypes.NOW,
        allowNull: false,
    },
    DeliveryDate: {
        type: DataTypes.DATE,
        defaultValue: DataTypes.NOW,
        allowNull: false,
    },
    DeliveryType: {
        type: DataTypes.ENUM(
            'Courier (cash)',
            'Courier (electronic prepayment)',
            'Courier (electronic payment on delivery)',
            'In-store pickup'
        ),
        allowNull: false,
    },
    UserId: {
        type: 'BINARY(16)',
        allowNull: true,
        references: {
            model: "Users",
            key: "Id"
        },
        onDelete: "CASCADE"
    },
    FirstName: {
        type: DataTypes.STRING(25),
        allowNull: true,
    },
    LastName: {
        type: DataTypes.STRING(25),
        allowNull: true,
    },
    Email: {
        type: DataTypes.STRING(30),
        allowNull: true,
    },
    Town: {
        type: DataTypes.STRING(50),
        allowNull: true,
    },
    Street: {
        type: DataTypes.STRING(50),
        allowNull: true,
    },
    PostalCode: {
        type: DataTypes.STRING(10),
        allowNull: true,
    },
    Phone: {
        type: DataTypes.STRING(12),
        allowNull: true,
    },
}, { define: { isUUID: true }, timestamps: false });

const PurchaseProducts = sequelize.define('PurchaseProducts', {
    Id: {
        type: 'BINARY(16)',
        allowNull: false,
        primaryKey: true,
        unique: 'compositeIndex'
    },
    Amount: {
        type: DataTypes.INTEGER.UNSIGNED,
        allowNull: false,
    },
    PurchaseId: {
        type: 'BINARY(16)',
        allowNull: false,
        primaryKey: true,
        unique: 'compositeIndex',
        references: {
            model: 'Purchases',
            key: 'Id',
        },
        onDelete: 'CASCADE',
    }
}, {
    hooks: {
        afterCreate: async (purchaseProduct, options) => {
            try {
                if (ProductsActions == null) return;

                const product = await ProductsActions.Select({
                    Id: purchaseProduct.Id.val.substring(15, 51),
                    Columns: ["Id", "Bought", "Amount"]
                }).then(x => x.response);

                if (product != null) {
                    let body = {};
                    body.Amount = Math.max(product.Amount - purchaseProduct.Amount, 0);
                    body.Bought = product.Bought + purchaseProduct.Amount;
                    body.Id = product.Id;

                    await ProductsActions.Update(body);
                }
            }
            catch (err) {
                appLog("Failed to properly create purchaseProduct:", err.message);
            }
        },
        afterDestroy: async (purchaseProduct, options) => {
            try {
                if (ProductsActions == null) return;

                const product = await ProductsActions.Select({
                    Id: Buffer.from(purchaseProduct.Id, 'binary').toString('hex'),
                    Columns: ["Id", "Bought", "Amount"]
                }).then(x => x.response);

                if (product != null) {
                    let body = {};
                    body.Bought = Math.max(product.Bought - purchaseProduct.Amount, 0);
                    body.Amount = product.Amount + purchaseProduct.Amount;
                    body.Id = product.Id;

                    await ProductsActions.Update(body);
                }
            }
            catch (err) {
                appLog("Failed to properly remove purchaseProduct:", err.message);
            }
        }
    },
    define: { isUUID: true },
    timestamps: false
});

const Logs = sequelize.define("Logs", {
    Timestamp: {
        primaryKey: true,
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW
    },
    UserCount: {
        type: DataTypes.INTEGER.UNSIGNED,
        allowNull: false,
    },
    BrandNewProductsCount: {
        type: DataTypes.INTEGER.UNSIGNED,
        allowNull: false,
    },
    DamagedProductsCount: {
        type: DataTypes.INTEGER.UNSIGNED,
        allowNull: false,
    },
    UsedProductsCount: {
        type: DataTypes.INTEGER.UNSIGNED,
        allowNull: false,
    },
}, { timestamps: false });

// Relations

Users.hasOne(UserPasswords, { foreignKey: 'UserId', onDelete: 'CASCADE' });
Users.hasMany(Products, { foreignKey: 'UserId', onDelete: 'CASCADE' });
Users.hasMany(Reviews, { foreignKey: 'UserId', onDelete: 'CASCADE' });
Users.hasMany(Purchases, { foreignKey: 'UserId', onDelete: 'CASCADE' });

UserPasswords.belongsTo(Users, { foreignKey: 'UserId', onDelete: 'CASCADE' });

Products.belongsTo(Users, { foreignKey: 'UserId', onDelete: 'CASCADE' });
Products.hasMany(Reviews, { foreignKey: 'ProductId', onDelete: 'CASCADE' });

Reviews.belongsTo(Users, { foreignKey: 'UserId', onDelete: 'CASCADE' });
Reviews.belongsTo(Products, { foreignKey: 'ProductId', onDelete: 'CASCADE' });

Purchases.belongsTo(Users, { foreignKey: 'UserId', onDelete: 'CASCADE' });
Purchases.hasMany(PurchaseProducts, { foreignKey: 'PurchaseId', onDelete: 'CASCADE' });

PurchaseProducts.belongsTo(Purchases, { foreignKey: 'PurchaseId', onDelete: 'CASCADE' });
PurchaseProducts.belongsTo(Products, { foreignKey: 'Id' });