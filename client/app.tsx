import { useEffect } from "react"
import { Route, Routes, useNavigate } from "react-router-dom"
import { MainPage } from "./components/main"
import { ProductPage } from "./components/product"
import { SearchPage } from "./components/search"
import { CreatorPage } from "./components/creator"
import { PurchasePage } from "./components/purchase"
import { SettingsPage } from "./components/settings"
import { RegisterPage } from "./components/register"
import { LogInPage } from "./components/login"
import { ProfilePage } from "./components/profile"
import { UpdatePage } from "./components/update"
import { useAppContext } from "./contexts/context"
import { fetchWithAuth, HexToUUID } from "./components/others"
import './style.css';

//Css rem value
export const rem = parseFloat(window.getComputedStyle(document.body).fontSize);

// Inner App component that has access to Router context
export function App() {
    const { setUser, setAuthChecked } = useAppContext();
    const navigate = useNavigate();

    useEffect(() => {
        //Pages with authentication to handle
        const paths = ['/settings', '/create'];

        //If session exists before, gets user's data
        fetchWithAuth("/api/check-auth", { method: "GET" })
        .then(async res => {
            const data = await res.json();
            
            if (res.ok) {
                if (data.User != null) {
                    data.User.Id = HexToUUID(data.User.Id);
                    setUser(data.User);
                    setAuthChecked(true);
                }
                //User is NULL, so this pages cannot be handle
                else if (paths.includes(window.location.pathname))
                    navigate("/");
            }
        })
        .catch(() => { 
            localStorage.removeItem("Token");
            setAuthChecked(true);
        });
    }, []);

    return (
        <>
            <Routes>
                <Route path="/" element={<MainPage />} />
                <Route path="/product/:id" element={<ProductPage />} />
                <Route path="/search" element={<SearchPage />} />
                <Route path="/create" element={<CreatorPage />} />
                <Route path="/product/update/:id" element={<UpdatePage />} />
                <Route path="/purchase" element={<PurchasePage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/profile/:userId" element={<ProfilePage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/login" element={<LogInPage />} />
            </Routes>
        </>
    );
}
