//Displays app logs
export function appLog(message) {
    const fDate = (numb) => {
        return numb.toString().padStart("2", "0");
    };

    const crrDate = new Date();
    const date = fDate(crrDate.getDate()) + "/" +
        fDate(parseInt(crrDate.getMonth() + 1))
        + "/" + fDate(crrDate.getFullYear()) + " "
        + fDate(crrDate.getHours()) + ":"
        + fDate(crrDate.getMinutes()) + ":"
        + fDate(crrDate.getSeconds());

    console.log(`${date} // ${message}`);
}