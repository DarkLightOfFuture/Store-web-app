import { rem } from "../app"
import { Nav, HexToUUID } from "./others"
import { useRef, useState, useEffect } from "react"
import { useAppContext } from "../contexts/context"
import { Link } from "react-router-dom"

export function MainPage() {
    return (
        <main id="main" className="grid grid-cols-[7.5%_85%_7.5%] grid-rows-[7vh_1fr_12.5vh] min-h-screen w-full">
            <Nav className="grid-area-none col-span-3 row-start-1 row-end-2" />
            <title>Store app</title>
            <aside className="col-start-1 col-end-2 row-start-2 row-end-3"></aside>
            <article className="col-start-2 col-end-3 row-start-2 row-end-3 bg-zinc-800 flex flex-col gap-6 py-2 px-8">
                <RecommendedProducts />
                <PopularCategories />
            </article>
            <aside className="col-start-3 col-end-4 row-start-2 row-end-3"></aside> 
            <footer className="col-span-3 row-start-3 row-end-4"></footer>
        </main>
    );
}

function RecommendedProducts() {
    const { setMessages } = useAppContext();

    const productsCont = useRef(null);
    const points = useRef(null);

    const [products, setProducts] = useState([]);

    const [crr, setCrr] = useState(0);
    const [ammountOfPoints, setAmmountOfPoints] = useState(null);

    //Gets recommended products
    useEffect(() => {
        const query = new URLSearchParams({
            Page: "1",
            Rows: "30",
            OrderBy: "RAND()"
        });

        ["Id", "Title", "Price", "ImgPaths"].forEach(el => query.append("Columns", el));

        fetch(`/api/product/getmany?${query}`, {
            method: "GET"
        })
        .then(async res => {
            const data = await res.json();

            if (res.ok) {
                data.response.Elements?.map(el => el.Id = HexToUUID(el.Id))

                setProducts(data.response.Elements)
            }
            else
                throw new Error(data.error);
        })
        .catch(err => {
            setMessages(state => [...state, {
                message: err.message,
                isError: true
            }]);
        });
    }, []);

    //Configures slider of recommended products
    useEffect(() => {
        if (products.length > 0) {
            let result;

            if (productsCont.current.scrollWidth != productsCont.current.clientWidth)
                result = Math.ceil(productsCont.current.scrollWidth / (Math.floor(productsCont.current.clientWidth / (11 * rem)) * 11 * rem));
            else
                result = 1;

            setAmmountOfPoints(result);
            
            new Array(result).fill(null).forEach((el, ind) => {
                const div = document.createElement("div");
                div.className = "size-[.8rem] bg-[#ede8e8] border-[.15rem] border-[#ede8e8] rounded-full transition-colors duration-[400ms] shadow-[inset_0px_0px_29px_-23px_rgb(22,_22,_24,_1)]";

                if (ind == 0) 
                    div.className = div.className.replace("bg-[#ede8e8]", "bg-[#2744b6]");

                points.current.appendChild(div);
            });
        }
    }, [products]);

    //Position of slider

    const changePointUp = () => {
        setCrr(crr + 1);

        points.current.querySelectorAll("*").forEach((el, ind) => {
            if ((crr + 1 < ammountOfPoints && ind == crr + 1) || ind == 0 && crr + 1 >= ammountOfPoints) {
                el.className = el.className.replace("bg-[#ede8e8]", "bg-[#2744b6]");

                if (ind == 0 && crr + 1 >= ammountOfPoints) {
                    setTimeout(() => {
                        productsCont.current.scrollTo(0, 0);
                        setCrr(0);
                    }, 1);
                }
            }
            else
                el.className = "size-[.8rem] bg-[#ede8e8] border-[.15rem] border-[#ede8e8] rounded-full transition-colors duration-[400ms] shadow-[inset_0px_0px_29px_-23px_rgb(22,_22,_24,_1)]";
        });

        productsCont.current.scrollBy(crr + 1 < ammountOfPoints ? Math.floor(productsCont.current.clientWidth / (11 * rem)) * 11 * rem : 0, 0);
    };

    const changePointDown = () => {
        setCrr(crr - 1);

        points.current.querySelectorAll("*").forEach((el, ind) => {
            if ((crr - 1 >= 0 && ind == crr - 1) || ind == ammountOfPoints - 1 && crr - 1 < 0) {
                el.classList.add("checked");

                if (ind == ammountOfPoints - 1 && crr - 1 < 0) {
                    setTimeout(() => {
                        productsCont.current.scrollTo(productsCont.current.scrollWidth, 0);
                        setCrr(ammountOfPoints - 1);
                    }, 1);
                }
            }
            else
                el.className = "";
        });

        productsCont.current.scrollBy(crr - 1 >= 0 ?
            -Math.floor(productsCont.current.clientWidth / (11 * rem)) * 11 * rem : 0, 0);
    }

    return (
        <div>
            {products.length != 0 && <h1>Recommended Products</h1>}
            {products.length != 0 && <div id="recommendedProducts" ref={productsCont} className="flex gap-4 overflow-x-hidden scroll-smooth">
                {products.map((el, id) => (
                    <Link key={id} className="recommendedProduct flex flex-col gap-[.9rem] w-[10rem] no-uderline text-inherit hover:no-underline mb-2" to={`product/${el.Id}`}>
                        <img className="w-[10rem] aspect-3/2 mb-[-.4rem]" src={el.ImgPaths[0]}/>
                        <p className="price text-xl">{Math.floor(el.Price)},<span>{((el.Price % 1) * 100).toFixed().toString().padStart(2, "0")}</span> zł</p>
                        <p className="text-[.8rem]/[1.2rem] text-justify cursor-pointer no-underline color-inherit">{el.Title}</p>
                    </Link>
                ))}
            </div>}
            {products.length != 0 && <div className="flex gap-[.4rem] justify-center mt-[.4rem]">
                <p onClick={changePointDown}>&lt;</p>
                <div ref={points} className="flex gap-[.3rem]"></div>
                <p onClick={changePointUp}>&gt;</p>
            </div>}
        </div>
    )
}

function PopularCategories() {
    const links = [
        "https://modernhouse-projekty.pl/wp-content/uploads/2024/10/01_Parterowy_projekt_domu_o_powierzchni_130_m2_NewHouse_761_Modern_House-scaled.webp",
        "https://as1.ftcdn.net/v2/jpg/01/28/03/88/1000_F_128038883_X7v2uUKzgeyGZdxC4mqNE4R02iJZVNds.jpg",
        "https://s22908.pcdn.co/wp-content/uploads/2023/07/most-hyped-up-games.jpg",
        "https://super-cars.pl/file/2119",
        "https://st3.depositphotos.com/1177973/13520/i/450/depositphotos_135200726-stock-photo-laptop-and-headphones-on-table.jpg",
        "https://aptekaszpitalna.pl/wp-content/uploads/2024/08/shutterstock_2432099501-scaled.jpg"
    ];

    const categories = ["House", "Clothes", "Games", "Automotive", "Electronics", "Health"];

    return (
        <div>
            <h1>Popular Categories</h1>
            <div id="popularCategories" className="flex gap-8 justify-center flex-wrap">
                {categories.map((el, ind) => (
                    <Link className="flex flex-col w-[12.5rem] text-inherit hover:no-underline" key={ind} to={`/search?category=${el}`}>
                        <img src={links[ind]} className="w-[12.5rem] h-[12.5rem] rounded-full" />
                        <h2 className="self-center text-center w-min px-[.3rem]">{el}</h2>
                    </Link>
                ))}
            </div>
        </div>
    )
}
