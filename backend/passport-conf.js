import { Strategy as JwtStrategy, ExtractJwt } from "passport-jwt";
import * as bcrypt from "bcrypt";

let Users = null;
export function injectUsers(val) { Users = val; }

export function Initialize(passport) {
    const authenticateUser = async (payload, done) => {
        try {
            if (Users == null) return;

            const user = await Users.Select({
                Id: payload.Id,
                Columns: ["Id", "IsAdmin", "FirstName", "LastName",
                    "Username", "Email", "Avatar", "Type"]
            }).then(x => x.response);
            
            return user
                ? done(null, { ...user.dataValues, IsCompany: user.Avatar != null })
                : done("User wasn't found in the database.", false);
        }
        catch (err) {
            return done(err);
        }
    }

    //Authentication
    passport.use(new JwtStrategy({
        jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
        secretOrKey: process.env.JWT_TOKEN_KEY
    }, authenticateUser));
}