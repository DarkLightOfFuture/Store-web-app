import { useState, useEffect } from "react"
import { Nav, NumberInput, HexToUUID, SetStars, UseAddToCart } from "./others"
import { useAppContext } from "../contexts/context"
import { Link } from "react-router-dom"

export function SearchPage() {
    //Number of products for page
    const rows = 20;

    //Page of results
    const [page, setPage] = useState(1);
    //Amount of products' pages
    const [maxPage, setMaxPage] = useState(null);

    //Wanted condition of product
    const [conditions, setConditions] = useState([]);
    //Price range (from)
    const [priceFrom, setPriceFrom] = useState(null);
    //Price range (to)
    const [priceTo, setPriceTo] = useState(null);
    //Order by of products
    const [orderBy, setOrderBy] = useState("");

    //Search params
    const search = new URLSearchParams(location.search);
    //Search query
    const searchQ = search.get("q");
    //Search category
    const searchC = search.get("category");

    useEffect(() => {
        if (searchQ != null) 
            document.title = `Search ${searchQ} | Store app`;
    }, [searchQ]);

    const [products, setProducts] = useState([]);

    //App context
    const { setMessages } = useAppContext(); 
    const addToCart = UseAddToCart();

    function SearchProducts(nexPage = false) {
        if (!nexPage)
            setPage(1);

        const query = new URLSearchParams({
            Page: page.toString(),
            Rows: rows.toString()
        });

        if (searchQ != null) {
            query.append("Condition", "Title");
            query.append("CondVal", searchQ);
        }

        if (searchC != null) {
            query.append("Condition", "Category");
            query.append("CondVal", searchC);
        }

        ["Id", "Title", "Rating", "RatingCount",
            "Price", "ImgPaths", "Cond", "Bought"].forEach(el => query.append("Columns", el))

        if (!isNaN(parseInt(priceFrom)) || !isNaN(parseInt(priceTo))) {
            query.append("Condition", "Price");

            let args = [];

            if (!isNaN(parseInt(priceFrom)))
                args.push(parseFloat(priceFrom))
            else
                args.push(null);

            if (!isNaN(parseInt(priceTo)))
                args.push(parseFloat(priceTo))
            else
                args.push(null);

            query.append("CondVal", JSON.stringify(args));
        }

        if (conditions.length > 0) {
            query.append("Condition", "Cond");
            query.append("CondVal", JSON.stringify(conditions));
        }

        switch (orderBy) {
            case "ascending":
                query.append("OrderBy", "Price");
                query.append("Order", (true).toString());
                
                break;
            case "descending":
                query.append("OrderBy", "Price");

                break;
            case "highest":
                query.append("OrderBy", "Rating");

                break;
        }

        fetch(`/api/product/getmany?${query}`, {
            method: "GET"
        })
        .then(async res => {
            const data = await res.json();

            if (res.ok) {
                data.response.Elements?.map(el => el.Id = HexToUUID(el.Id))
                
                setMaxPage(Math.ceil(data.response.Count / rows));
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
    }

    //Searches products at beginning
    useEffect(() => SearchProducts(), []);
    //Searches products after order by or condition change
    useEffect(() => SearchProducts(), [orderBy, conditions]);

    //Choose next page of products
    useEffect(() => {
        if (page <= maxPage)
            SearchProducts(true);
    }, [page]);

    //Changes price range
    useEffect(() => {
        const timeoutId = setTimeout(() => SearchProducts(), 500);

        return () => clearTimeout(timeoutId);
    }, [priceFrom, priceTo]);

    //Changes wanted conditions of product
    function ChangeConditions(val) {
        if (conditions.includes(val))
            setConditions(s => s.filter(el => el != val));
        else 
            setConditions(s => [...s, val]);
    }

    function AddToCartFun(el) {
        addToCart(el);
        setProducts(s => s.map(p => p.Id == el.Id ? ({ ...p, IsAdded: true }) : p));
    }

    return (
        <main id="mainSearch" className="grid grid-cols-[18.5%_18%_45%_18.5%] grid-rows-[7vh_1fr_12.5vh] min-h-screen w-full">
            <Nav className="col-span-4 row-start-1 row-end-2" />
            <aside className="col-start-1 col-end-2 row-start-2 row-end-3"></aside>

            {/* Filters */}

            <div className="col-start-2 col-end-3 row-start-2 row-end-3 bg-zinc-800 mr-4 pb-4 flex flex-col text-sm h-min rounded-bl-2xl">
                <h4>Price (in zł)</h4>
                <div className="priceRange flex gap-2 justify-center p-2 pt-0 ">
                    <p>From </p>
                    <NumberInput sendValue={setPriceFrom} initVal={""} />
                    <p>To </p> 
                    <NumberInput sendValue={setPriceTo} initVal={""} />
                </div>
                <h4 className="mt-4">Product condition</h4>
                <div className="flex flex-col ml-4 gap-[.4rem] text-[600]">
                    <p><input type="checkbox" onChange={e => ChangeConditions(e.target.value)} value="brand new" /> Brand new</p>
                    <p><input type="checkbox" onChange={e => ChangeConditions(e.target.value)} value="damaged" /> Damaged</p>
                    <p><input type="checkbox" onChange={e => ChangeConditions(e.target.value)} value="used" /> Used</p>
                </div>
            </div>

            <article className="row-start-2 row-end-3 col-start-3 col-end-4 pt-6">
                <div className="flex justify-center border-b-[.15rem] border-zinc-700 pb-[.9rem] px-4" >
                    {/* Order by */}
                    <div className="selectBox ml-auto">
                        <p>Sort by</p>
                        <select value={orderBy} onChange={e => setOrderBy(e.target.value)}>
                            <option value="">Choose an option</option>
                            <option value="descending">Price (descending)</option>
                            <option value="ascending">Price (ascending)</option>
                            <option value="highest">Rating (highest)</option>
                        </select>
                    </div>
                    {/* Page */}
                    { maxPage != null && <div className="text-lg ml-auto flex gap-2 items-center">
                        <NumberInput className="text-lg w-[4.5rem] text-center" sendValue={setPage} initVal={page} max={maxPage} />
                        <p>Of {maxPage}</p>
                        <label className="cursor-pointer text-[#ee950b] text-800 text-xl" onClick={() => setPage(s => s < maxPage ? ++s : s)}>&gt;</label>
                    </div>}
                </div>
                <div className="products">
                    {/* Products */}
                    {products.map((el, i) => (
                        <Link key={i} to={`/product/${el.Id}`} className="product">
                            <div className="details">
                                <img src={el.ImgPaths[0]} />
                                <div className="description">
                                    <p>{el.Title}</p>
                                    <div>
                                        <p>{Math.round(el.Rating * 100) / 100}</p>
                                        {SetStars(el.Rating)}
                                        <p>({el.RatingCount})</p>
                                    </div>
                                    <p className="amountOfCustomers"><span>{el.Bought} persons</span> bought this offer</p>
                                </div>
                            </div>
                            <div className="buy">
                                <p className="price">{Math.floor(el.Price)},<span>{((el.Price % 1) * 100).toFixed().toString().padStart(2, "0")}</span> zł</p>
                                <p className="cond"><span>Condition:</span> {el.Cond}</p>
                                {!el.IsAdded && <input type="button" onClick={(e) => { e.preventDefault(); AddToCartFun(el) }} value="Add to cart" />}
                            </div>
                        </Link>
                    ))}
                </div>
            </article>
            <aside className="row-start-2 row-end-3 col-start-4 col-end-5"></aside>
            <footer className="row-start-3 row-end-4 col-span-4"></footer>
        </main>
    );
}