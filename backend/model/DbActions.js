import * as sequelize from "sequelize";
import { literal, fn, Op } from "sequelize"
import * as uuid from "uuid";
import "sequelize";

const uuidCols = ["ProductId", "UserId", "PurchaseId"];

export function HexToUUID(hex) {
    hex = hex.toLowerCase();

    return `${hex.substring(0, 8)}-${hex.substring(8, 12)}-${hex.substring(12, 16)}-${hex.substring(16, 20)}-${hex.substring(20, 32)}`;
}

function IsValidJSON(str, send = false) {
    try {
        const val = JSON.parse(str);

        return send ? val : true;
    } catch (e) {
        return send ? null : false;
    }
};

function createAttributes(cols, isUUID = false) {
    let result = [];

    cols.forEach(col => {
        if (uuidCols.includes(col) || (col == "Id" && isUUID))
            result.push([fn("HEX", sequelize.col(col)), col]);
        else
            result.push(col);
    });

    
    return result;
}

function createWhere(body, isUUID = false) {
    let result = {};

    const whereFunc = (obj, condition, condVal) => {
        if (uuidCols.includes(condition) || (condition == "Id" && isUUID)) {
            const cleanUUID = condVal.replaceAll("-", '');
            obj[condition] = Buffer.from(cleanUUID, 'hex');
        }
        else if (!IsValidJSON(condVal)) {
            if (typeof condVal != "string")
                obj[condition] = condVal;
            else
                obj[condition] = { [Op.like]: `%${condVal}%` };
        }
        else {
            const json = JSON.parse(condVal);

            // ENUM
            if (condition != "Price")
                obj[condition] = json;
            else if (json.length == 2) {
                if (json[0] != null && json[1] != null)
                    obj[condition] = { [Op.between]: [parseFloat(json[0]), parseFloat(json[1])] };
                else if (json[0] == null)
                    obj[condition] = { [Op.lte]: parseFloat(json[1]) }  
                else
                    obj[condition] = { [Op.gte]: parseFloat(json[0]) }  
            }
        }
    };

    if (typeof body["Condition"] != "object")
        whereFunc(result, body["Condition"], body["CondVal"]);
    else
        body["Condition"].forEach((cond, i) => whereFunc(result, cond, body['CondVal'][i]));

    return result;
}

export class DbActions {
    constructor(model, getModelRef) {
        this.Model = model;
        this.isUUID = model.options.define?.isUUID;
        this.getModelRef = getModelRef;
    }

    async Select(body, selectMany = false, findBy = null) {
        if (!selectMany) {
            body["Condition"] = findBy == null? "Id" : findBy;
            body["CondVal"] = body[findBy == null ? "Id" : findBy];
        }

        let params = {
            attributes: createAttributes(body["Columns"], this.isUUID),
            where: body["Condition"] != null ? createWhere(body, this.isUUID) : {}
        }

        // JOIN
        let tableJoin = null;

        if (body["Join"] != undefined) {
            const join = IsValidJSON(body["Join"], true);
            if (join != null) body["Join"] = join;

            tableJoin = body.Join.Table.slice(0, -1);

            params["include"] = [{
                model: this.getModelRef(body["Join"]["Table"]),
                required: true,
                attributes: createAttributes(body["Join"]["Columns"])
            }];
        }
        
        // Exports join columns from object to main result
        const joinFunc = (el) => {
            if (body["Join"] != undefined) {
                el = el.get({ plain: true });
                Object.assign(el, el[tableJoin]);
                delete el[tableJoin];

                return el
            }

            return el;
        };

        // ORDER BY
        if (body["Order"] != null) {
            if (body["OrderBy"] == "RAND()")
                params["order"] = sequelize.random();
            else
                params["order"] = [[body["OrderBy"], body["Order"] == "true" ? "ASC" : "DESC"]]
        }

        // LIMIT
        if (body["Page"] != null) {
            params["offset"] = (body["Page"] - 1) * body["Rows"];
            params["limit"] = parseInt(body["Rows"]);
        }

        if (selectMany) {
            let elements = await this.Model.findAll(params);
            elements = elements.map(el => el = joinFunc(el));

            return { response: { Elements: elements, Count: elements.length } };
        }
        else {
            const element = await this.Model.findOne(params);
            
            if (element === null)
                return { error: `The element with id = ${body["Id"]} doesn't exist in a database.` };
            else 
                return { response: joinFunc(element) };
        }
    }

    async Insert(body, preserveId = false) {
        if (this.isUUID && !preserveId)
            body["Id"] = uuid.v4();

        Object.keys(body).forEach(key => {
            if (uuidCols.includes(key) || (key == "Id" && this.isUUID)) {
                body[key] = literal(`UNHEX(REPLACE('${body[key]}', "-", ''))`);
            }
        });

        await this.Model.create(body, { fromApi: true });
        return { error: null };
    }

    async Remove(body) {
        body["Condition"] = "Id";
        body["CondVal"] = body["Id"];

        await this.Model.destroy({ where: createWhere(body, this.isUUID), individualHooks: true });
        return { error: null };
    }

    async Update(body, idField = null) {
        body["Condition"] = idField == null ? "Id" : idField;
        body["CondVal"] = body[idField == null ? "Id" : idField];
        delete body[idField == null ? "Id" : idField];

        await this.Model.update(body, { where: createWhere(body, this.isUUID), fromApi: true });
        return { error: null };
    }
}
