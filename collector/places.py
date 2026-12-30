"""District -> division lookup (current 8 divisions), with alternate spellings."""

DIVISIONS = {
    "Barisal": "Barguna Barisal Bhola Jhalokathi Patuakhali Pirojpur",
    "Chattogram": "Bandarban Brahmanbaria Chandpur Chattogram Cumilla Coxs_Bazar Feni "
                  "Khagrachhari Lakshmipur Noakhali Rangamati",
    "Dhaka": "Dhaka Faridpur Gazipur Gopalganj Kishoreganj Madaripur Manikganj Munshiganj "
             "Narayanganj Narsingdi Rajbari Shariatpur Tangail",
    "Khulna": "Bagerhat Chuadanga Jessore Jhenaidah Khulna Kushtia Magura Meherpur Narail Satkhira",
    "Mymensingh": "Jamalpur Mymensingh Netrokona Sherpur",
    "Rajshahi": "Bogura Joypurhat Naogaon Natore Nawabganj Pabna Rajshahi Sirajganj",
    "Rangpur": "Dinajpur Gaibandha Kurigram Lalmonirhat Nilphamari Panchagarh Rangpur Thakurgaon",
    "Sylhet": "Habiganj Moulvibazar Sunamganj Sylhet",
}
DISTRICT_TO_DIVISION = {
    d.replace("_", " "): div for div, ds in DIVISIONS.items() for d in ds.split()
}

# Other spellings -> the spelling used on the website.
ALIASES = {
    "barishal": "Barisal", "jashore": "Jessore", "bogra": "Bogura", "comilla": "Cumilla",
    "chittagong": "Chattogram", "cox's bazar": "Coxs Bazar", "coxsbazar": "Coxs Bazar",
    "chapainawabganj": "Nawabganj", "chapai nawabganj": "Nawabganj", "jhalokati": "Jhalokathi",
    "netrakona": "Netrokona", "maulvibazar": "Moulvibazar", "khagrachari": "Khagrachhari",
    "laxmipur": "Lakshmipur",
}
_BY_LOWER = {d.lower(): d for d in DISTRICT_TO_DIVISION}


def district(name):
    key = " ".join((name or "").split()).lower()
    return ALIASES.get(key) or _BY_LOWER.get(key) or " ".join((name or "").split())


def division(name):
    return DISTRICT_TO_DIVISION.get(district(name), "")
